from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Protocol
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .config import Settings


logger = logging.getLogger("uvicorn.error.catalogo")


class GitHubClientError(Exception):
    pass


@dataclass
class GitHubUnavailable(GitHubClientError):
    message: str = "GitHub indisponível no momento."


class GitHubTimeout(GitHubUnavailable):
    pass


@dataclass
class GitHubRateLimit(GitHubClientError):
    message: str = "Limite de consultas do GitHub atingido."
    retry_after_seconds: int | None = None
    tentar_em: str | None = None


@dataclass
class RepoData:
    id: int | str
    name: str
    html_url: str
    fork: bool
    description: str | None
    languages: dict[str, int]
    readme_text: str | None
    readme_url: str | None


class Clock(Protocol):
    def now(self) -> datetime: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(timezone.utc)


def _parse_next_link(link_header: str | None) -> str | None:
    if not link_header:
        return None
    # Format: <url>; rel="next", <url>; rel="last"
    parts = link_header.split(",")
    for part in parts:
        section = [s.strip() for s in part.split(";")]
        if len(section) < 2:
            continue
        url_part = section[0]
        rels = [s for s in section[1:] if s.startswith("rel=")]
        for rel in rels:
            if rel == 'rel="next"' or rel == "rel='next'" or rel == "rel=next":
                if url_part.startswith("<") and url_part.endswith(">"):
                    return url_part[1:-1]
                return url_part
    return None


def _iso_utc(dt: datetime) -> str:
    dt = dt.astimezone(timezone.utc)
    return dt.replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _parse_retry_after(value: str | None, now: datetime) -> tuple[int | None, str | None]:
    if not value:
        return None, None
    value = value.strip()
    if not value:
        return None, None
    # seconds
    if value.isdigit():
        seconds = int(value)
        return seconds, _iso_utc(now.fromtimestamp(now.timestamp() + seconds, tz=timezone.utc))
    # HTTP date
    try:
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        seconds = max(0, int((dt - now).total_seconds()))
        return seconds, _iso_utc(dt)
    except Exception:
        return None, None


def _parse_rate_limit_reset(value: str | None) -> str | None:
    if not value:
        return None
    value = value.strip()
    if not value or not value.isdigit():
        return None
    try:
        ts = int(value)
        dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        return _iso_utc(dt)
    except Exception:
        return None


def _is_rate_limited(status: int, headers: dict[str, str], body: Any) -> bool:
    if status == 429:
        return True
    if status != 403:
        return False
    remaining = headers.get("x-ratelimit-remaining")
    if remaining is not None and remaining.strip() == "0":
        return True
    # Some APIs indicate rate limit in message
    if isinstance(body, dict):
        msg = str(body.get("message", "")).lower()
        if "rate limit" in msg or "abuse" in msg:
            return True
    # If Retry-After present on 403, treat as limit
    if headers.get("retry-after"):
        return True
    return False


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        return None


class GitHubClient:
    # Única origem autorizada a receber o token (API oficial do GitHub, HTTPS padrão).
    _GITHUB_TOKEN_ORIGIN = ("https", "api.github.com", 443)

    def __init__(self, settings: Settings, clock: Clock | None = None):
        self.settings = settings
        self.clock = clock or SystemClock()
        self._trusted_api_origin = self._origin_of(self.settings.github_api_base)
        self._opener = build_opener(_NoRedirect)
        self._collection_deadline_monotonic: float | None = None

    def begin_collection(self) -> None:
        """Inicia um orçamento de tempo para uma coleta completa."""
        budget = float(getattr(self.settings, "github_collect_timeout_seconds", 20.0) or 20.0)
        if budget <= 0:
            budget = 20.0
        self._collection_deadline_monotonic = time.monotonic() + budget

    def _check_budget(self) -> None:
        deadline = self._collection_deadline_monotonic
        if deadline is not None and time.monotonic() >= deadline:
            raise GitHubTimeout("Tempo limite da coleta excedido.")

    def _remaining_timeout(self) -> float:
        """Timeout efetivo desta chamada, respeitando o orçamento total."""
        per_call = float(self.settings.request_timeout_seconds)
        deadline = self._collection_deadline_monotonic
        if deadline is None:
            return per_call
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise GitHubTimeout("Tempo limite da coleta excedido.")
        return min(per_call, remaining)

    def _read_limited(self, resp: Any) -> bytes:
        """Lê o corpo respeitando um limite de bytes."""
        max_bytes = int(getattr(self.settings, "github_max_response_bytes", 2_000_000) or 2_000_000)
        if max_bytes < 1024:
            max_bytes = 1024
        chunks: list[bytes] = []
        total = 0
        while True:
            self._check_budget()
            chunk = resp.read(65536)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise GitHubUnavailable("Resposta do GitHub excedeu o limite de tamanho.")
            chunks.append(chunk)
        return b"".join(chunks)

    @staticmethod
    def _origin_of(url: str) -> tuple[str, str, int | None] | None:
        try:
            parts = urlsplit(url)
        except Exception:
            return None
        if parts.scheme not in {"http", "https"} or not parts.hostname:
            return None
        scheme = parts.scheme.lower()
        port = parts.port
        if port is None:
            port = 443 if scheme == "https" else 80
        return (scheme, parts.hostname.lower(), port)

    def _is_trusted_api_url(self, url: str) -> bool:
        origin = self._origin_of(url)
        return origin is not None and origin == self._trusted_api_origin

    def _is_github_api_token_url(self, url: str) -> bool:
        # Token NUNCA vai para o simulador/local nem para origens configuráveis;
        # somente para a API oficial do GitHub em HTTPS porta padrão.
        return self._origin_of(url) == self._GITHUB_TOKEN_ORIGIN

    def _headers_for(self, url: str, *, accept_json: bool = True) -> dict[str, str]:
        headers = {
            "User-Agent": "portfolio-rpg-maestro",
        }
        if accept_json:
            headers["Accept"] = "application/vnd.github+json"
        # O token só é enviado para https://api.github.com (porta HTTPS padrão).
        # Nunca é enviado ao simulador/local nem a outras origens, mesmo se
        # configuradas como base da API.
        if self.settings.github_token and self._is_github_api_token_url(url):
            headers["Authorization"] = f"Bearer {self.settings.github_token}"
        return headers

    def _is_allowed_readme_download_url(self, url: str) -> bool:
        # Permite a própria origem configurada (útil para o simulador local) e
        # hosts conhecidos do GitHub para download de README. Para hosts
        # externos, exige HTTPS.
        origin = self._origin_of(url)
        if origin is None:
            return False
        if self._is_trusted_api_url(url):
            return True
        scheme, host, _port = origin
        if scheme != "https":
            return False
        allowed_hosts = {
            "raw.githubusercontent.com",
            "github.com",
            "objects.githubusercontent.com",
            "codeload.github.com",
        }
        return host in allowed_hosts or host.endswith(".githubusercontent.com")

    def _open(self, url: str, *, accept_json: bool = True) -> tuple[bytes, dict[str, str], int, str]:
        """Abre URL seguindo redirecionamentos manualmente, sem vazar Authorization
        para origens não confiáveis. Retorna (raw, headers, status, final_url)."""
        current = url
        for _ in range(5):
            self._check_budget()
            headers = self._headers_for(current, accept_json=accept_json)
            req = Request(current, headers=headers, method="GET")
            try:
                resp = self._opener.open(req, timeout=self._remaining_timeout())
                try:
                    raw = self._read_limited(resp)
                    status = getattr(resp, "status", 200)
                    resp_headers = {k.lower(): v for k, v in resp.headers.items()}
                finally:
                    resp.close()
                return raw, resp_headers, status, current
            except GitHubClientError:
                raise
            except HTTPError as e:
                # Redirecionamento: seguir manualmente para controlar headers.
                if e.code in {301, 302, 303, 307, 308}:
                    location = e.headers.get("Location") if e.headers else None
                    if not location:
                        raw = self._read_limited(e)
                        return raw, {k.lower(): v for k, v in (e.headers.items() if e.headers else [])}, e.code, current
                    next_url = urljoin(current, location)
                    # Não seguir redirecionamento para esquema/origem inválida quando
                    # a requisição original era autenticada para a API confiável.
                    if not self._is_trusted_api_url(next_url):
                        # Permitimos seguir sem auth apenas se o chamador não estiver
                        # exigindo API confiável; aqui tratamos como indisponível para
                        # evitar vazamento/ambiguidade.
                        raise GitHubUnavailable("Redirecionamento para origem não confiável.")
                    current = next_url
                    continue
                raw = self._read_limited(e)
                resp_headers = {k.lower(): v for k, v in (e.headers.items() if e.headers else [])}
                return raw, resp_headers, e.code, current
            except (URLError, TimeoutError, ValueError, OSError) as e:
                if isinstance(getattr(e, "reason", e), TimeoutError):
                    raise GitHubTimeout("Tempo limite da requisição excedido.") from e
                raise GitHubUnavailable("Não foi possível contatar o GitHub.") from e
        raise GitHubUnavailable("Excesso de redirecionamentos.")

    def _request_json(self, url: str) -> tuple[Any, dict[str, str], int]:
        if not self._is_trusted_api_url(url):
            raise GitHubUnavailable("Origem da API não confiável.")
        raw, headers, status, _final = self._open(url, accept_json=True)
        if status >= 400:
            body = None
            if raw:
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = None
            if _is_rate_limited(status, headers, body):
                now = self.clock.now()
                retry_seconds, tentar_em = _parse_retry_after(headers.get("retry-after"), now)
                if not tentar_em:
                    tentar_em = _parse_rate_limit_reset(headers.get("x-ratelimit-reset"))
                if tentar_em and retry_seconds is None:
                    try:
                        dt = datetime.fromisoformat(tentar_em.replace("Z", "+00:00"))
                        retry_seconds = max(0, int((dt - now).total_seconds()))
                    except Exception:
                        retry_seconds = None
                raise GitHubRateLimit(
                    retry_after_seconds=retry_seconds,
                    tentar_em=tentar_em,
                )
            if status == 404:
                raise GitHubUnavailable(f"Recurso não encontrado: {url}")
            raise GitHubUnavailable(f"Erro do GitHub (HTTP {status}).")
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception as e:
            raise GitHubUnavailable("Resposta inválida do GitHub.") from e
        return body, headers, status

    def _request_json_optional(self, url: str) -> tuple[Any | None, dict[str, str], int | None]:
        """Returns (None, headers, 404) for 404; raises for other errors."""
        if not self._is_trusted_api_url(url):
            raise GitHubUnavailable("Origem da API não confiável.")
        raw, headers, status, _final = self._open(url, accept_json=True)
        if status == 404:
            return None, headers, 404
        if status >= 400:
            body = None
            if raw:
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = None
            if _is_rate_limited(status, headers, body):
                now = self.clock.now()
                retry_seconds, tentar_em = _parse_retry_after(headers.get("retry-after"), now)
                if not tentar_em:
                    tentar_em = _parse_rate_limit_reset(headers.get("x-ratelimit-reset"))
                if tentar_em and retry_seconds is None:
                    try:
                        dt = datetime.fromisoformat(tentar_em.replace("Z", "+00:00"))
                        retry_seconds = max(0, int((dt - now).total_seconds()))
                    except Exception:
                        retry_seconds = None
                raise GitHubRateLimit(retry_after_seconds=retry_seconds, tentar_em=tentar_em)
            raise GitHubUnavailable(f"Erro do GitHub (HTTP {status}).")
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception as e:
            raise GitHubUnavailable("Resposta inválida do GitHub.") from e
        return body, headers, status

    def list_repos(self) -> list[dict[str, Any]]:
        repos: list[dict[str, Any]] = []
        seen_ids: set[Any] = set()
        seen_page_urls: set[str] = set()
        max_pages = int(getattr(self.settings, "github_max_pages", 50) or 50)
        if max_pages < 1:
            max_pages = 1
        params = urlencode({"type": "owner", "per_page": 100})
        url = f"{self.settings.github_api_base}/users/{self.settings.github_username}/repos?{params}"
        pages_fetched = 0
        while url:
            self._check_budget()
            if url in seen_page_urls:
                raise GitHubUnavailable("Paginação repetida detectada.")
            seen_page_urls.add(url)
            pages_fetched += 1
            if pages_fetched > max_pages:
                raise GitHubUnavailable("Limite de páginas da coleta excedido.")
            if not self._is_trusted_api_url(url):
                raise GitHubUnavailable("URL de paginação fora da origem confiável.")
            started = time.monotonic()
            try:
                body, headers, _status = self._request_json(url)
            finally:
                logger.info("catalogo pagina=%d duracao_ms=%.1f", pages_fetched, (time.monotonic() - started) * 1000)
            if not isinstance(body, list):
                raise GitHubUnavailable("Resposta inválida do GitHub (lista esperada).")
            for item in body:
                if not isinstance(item, dict):
                    raise GitHubUnavailable("Resposta inválida do GitHub (item inválido).")
                repo_id = item.get("id", item.get("node_id"))
                if repo_id in seen_ids:
                    continue
                seen_ids.add(repo_id)
                repos.append(item)
            next_url = _parse_next_link(headers.get("link"))
            if next_url and not self._is_trusted_api_url(next_url):
                # Não segue paginação para fora da origem confiável (nem envia token).
                raise GitHubUnavailable("URL de paginação fora da origem confiável.")
            url = next_url
        return repos

    def get_languages(self, repo_name: str) -> dict[str, int]:
        owner = self.settings.github_username
        url = f"{self.settings.github_api_base}/repos/{owner}/{repo_name}/languages"
        body, _headers, _status = self._request_json(url)
        if not isinstance(body, dict):
            raise GitHubUnavailable("Resposta inválida do GitHub (linguagens).")
        result: dict[str, int] = {}
        for k, v in body.items():
            if isinstance(k, str) and isinstance(v, int) and v >= 0:
                result[k] = v
            elif isinstance(k, str) and isinstance(v, (int, float)) and v >= 0:
                result[k] = int(v)
            else:
                # ignore malformed entries but keep going
                continue
        return result

    def get_readme(self, repo_name: str, default_branch: str | None = None) -> tuple[str | None, str | None]:
        owner = self.settings.github_username
        url = f"{self.settings.github_api_base}/repos/{owner}/{repo_name}/readme"
        body, _headers, status = self._request_json_optional(url)
        if status == 404 or body is None:
            return None, None
        if not isinstance(body, dict):
            raise GitHubUnavailable("Resposta inválida do GitHub (README).")
        # The README API may return content base64; but also may return download_url/html_url.
        # For our purposes we need the text to extract a summary and the html_url as source.
        html_url = body.get("html_url")
        if not isinstance(html_url, str) or not html_url:
            # construct fallback
            branch = default_branch or "main"
            html_url = f"https://github.com/{owner}/{repo_name}/blob/{branch}/README.md"
        # Try to decode content
        content = body.get("content")
        encoding = body.get("encoding")
        text: str | None = None
        if isinstance(content, str) and encoding == "base64":
            try:
                import base64

                text = base64.b64decode(content).decode("utf-8", errors="replace")
            except Exception:
                text = None
        elif isinstance(content, str):
            text = content
        # If no content but we got metadata, try download_url
        if text is None:
            download_url = body.get("download_url")
            if isinstance(download_url, str) and download_url:
                if not self._is_allowed_readme_download_url(download_url):
                    # Destino não permitido: não tenta baixar (e nunca envia token).
                    return None, html_url
                text = self._download_text(download_url)
        return text, html_url

    def _download_text(self, url: str) -> str | None:
        # download_url pode apontar para host externo conhecido (raw.githubusercontent.com).
        # Nunca envia Authorization; só acessa destinos permitidos.
        if not self._is_allowed_readme_download_url(url):
            return None
        headers = {"User-Agent": "portfolio-rpg-maestro"}
        current = url
        for _ in range(5):
            self._check_budget()
            req = Request(current, headers=headers, method="GET")
            try:
                resp = self._opener.open(req, timeout=self._remaining_timeout())
                try:
                    raw = self._read_limited(resp)
                    status = getattr(resp, "status", 200)
                finally:
                    resp.close()
            except GitHubClientError:
                raise
            except HTTPError as e:
                if e.code in {301, 302, 303, 307, 308}:
                    location = e.headers.get("Location") if e.headers else None
                    if not location:
                        return None
                    next_url = urljoin(current, location)
                    if not self._is_allowed_readme_download_url(next_url):
                        return None
                    current = next_url
                    continue
                if e.code == 404:
                    return None
                raise GitHubUnavailable("Não foi possível ler o README.")
            except (URLError, TimeoutError, OSError) as e:
                if isinstance(getattr(e, "reason", e), TimeoutError):
                    raise GitHubTimeout("Tempo limite da requisição excedido.") from e
                raise GitHubUnavailable("Não foi possível ler o README.") from e
            if status >= 400:
                if status == 404:
                    return None
                raise GitHubUnavailable("Não foi possível ler o README.")
            try:
                return raw.decode("utf-8", errors="replace")
            except Exception:
                return None
        return None

    def fetch_repo(self, item: dict[str, Any]) -> RepoData:
        name = item.get("name")
        if not isinstance(name, str) or not name:
            raise GitHubUnavailable("Resposta inválida do GitHub (nome ausente).")
        html_url = item.get("html_url")
        if not isinstance(html_url, str) or not html_url:
            html_url = f"https://github.com/{self.settings.github_username}/{name}"
        fork = bool(item.get("fork", False))
        description = item.get("description")
        if description is not None and not isinstance(description, str):
            description = str(description)
        repo_id = item.get("id", item.get("node_id", name))
        default_branch = item.get("default_branch") if isinstance(item.get("default_branch"), str) else None

        languages = self.get_languages(name)
        readme_text = None
        readme_url = None
        # Only fetch README when description is missing/empty
        if description is None or not description.strip():
            readme_text, readme_url = self.get_readme(name, default_branch=default_branch)

        return RepoData(
            id=repo_id,
            name=name,
            html_url=html_url,
            fork=fork,
            description=description,
            languages=languages,
            readme_text=readme_text,
            readme_url=readme_url,
        )
