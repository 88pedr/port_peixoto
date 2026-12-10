from __future__ import annotations

import logging
import math
import re
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from .config import Settings
from .github_client import (
    Clock,
    GitHubClient,
    GitHubRateLimit,
    GitHubTimeout,
    GitHubUnavailable,
    RepoData,
    SystemClock,
)
from .models import CacheInfo, CatalogoSucesso, Estatistica, Falha, Projeto


logger = logging.getLogger("uvicorn.error.catalogo")


def _iso_utc(dt: datetime) -> str:
    dt = dt.astimezone(timezone.utc)
    return dt.replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _normalize_space(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _strip_markdown(text: str) -> str:
    # Remove images/links markup but keep link text
    text = re.sub(r"!\[[^\]]*\]\([^\)]*\)", " ", text)
    text = re.sub(r"\[([^\]]+)\]\([^\)]*\)", r"\1", text)
    # Remove code fences markers inline
    text = re.sub(r"`{1,3}", "", text)
    # Remove HTML tags
    text = re.sub(r"<[^>]+>", " ", text)
    # Remove emphasis markers (preserve word boundaries)
    text = re.sub(r"[*_~]+", " ", text)
    # Remove heading markers
    text = re.sub(r"^\s{0,3}#{1,6}\s*", "", text)
    return text


def _norm_compare(text: str) -> str:
    t = _normalize_space(text).lower()
    t = t.replace("-", " ").replace("_", " ")
    t = re.sub(r"[^a-z0-9áàâãéêíóôõúç ]+", " ", t, flags=re.IGNORECASE)
    return _normalize_space(t)


def extract_readme_summary(readme_text: str | None, repo_name: str) -> str | None:
    if not readme_text:
        return None
    lines = readme_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    repo_name_norm = _norm_compare(repo_name)
    candidates: list[str] = []
    in_code_block = False
    for raw in lines:
        line = raw.strip()
        if not line:
            if candidates:
                break
            continue
        if line.startswith("```"):
            in_code_block = not in_code_block
            continue
        if in_code_block:
            continue
        if line.startswith("![") or line.startswith("[![") or line.startswith("<"):
            continue
        if re.match(r"^\|?[-:| ]+\|?$", line):
            continue
        cleaned = _normalize_space(_strip_markdown(line))
        if not cleaned:
            continue
        if len(cleaned) < 3:
            continue
        cleaned_norm = _norm_compare(cleaned)
        if not cleaned_norm:
            continue
        if cleaned_norm == repo_name_norm:
            continue
        if cleaned_norm in {"readme", "about", "sobre", "projeto", "project"}:
            continue
        candidates.append(cleaned)
        break

    if not candidates:
        return None
    summary = candidates[0]
    if len(summary) > 220:
        summary = summary[:217].rstrip() + "..."
    return summary


@dataclass
class CachedCatalog:
    catalog: CatalogoSucesso
    consultado_em_dt: datetime
    expira_em_dt: datetime


class CatalogService:
    def __init__(self, settings: Settings, client: GitHubClient | None = None, clock: Clock | None = None):
        self.settings = settings
        self.clock = clock or SystemClock()
        self.client = client or GitHubClient(settings, clock=self.clock)
        self._lock = threading.Lock()
        self._cache: CachedCatalog | None = None
        self._blocked_until: datetime | None = None
        self._last_rate_limit: Falha | None = None
        self._failure_retry_until: datetime | None = None
        self._last_failure: Falha | None = None

    def _now(self) -> datetime:
        return self.clock.now().astimezone(timezone.utc)

    def _build_project(self, repo: RepoData) -> Projeto:
        description = repo.description if (repo.description and repo.description.strip()) else None
        if description:
            resumo = description.strip()
            origem = "descricao"
            fonte = repo.html_url
        else:
            readme = extract_readme_summary(repo.readme_text, repo.name)
            resumo = readme or "Finalidade não documentada"
            origem = "readme" if readme else "lacuna"
            fonte = (repo.readme_url or repo.html_url) if readme else None

        return Projeto(
            name=repo.name,
            html_url=repo.html_url,
            fork=repo.fork,
            description=description,
            resumo=resumo,
            origem_resumo=origem,
            fonte_resumo=fonte,
            languages=repo.languages,
        )

    def _build_stats(self, projects: list[Projeto]) -> tuple[list[Estatistica], int]:
        totals: dict[str, dict[str, int]] = {}
        total_bytes = 0
        for p in projects:
            if p.fork:
                continue
            for lang, size in (p.languages or {}).items():
                if not isinstance(lang, str):
                    continue
                if not isinstance(size, int) or size <= 0:
                    # ignore non-positive / invalid
                    continue
                total_bytes += size
                entry = totals.setdefault(lang, {"bytes": 0, "projetos": 0})
                entry["bytes"] += size
                entry["projetos"] += 1

        stats: list[Estatistica] = []
        for name, data in totals.items():
            percent = (100.0 * data["bytes"] / total_bytes) if total_bytes > 0 else 0.0
            # round to 2 decimals
            percent = round(percent + 1e-12, 2)
            stats.append(
                Estatistica(
                    nome=name,
                    bytes=data["bytes"],
                    projetos=data["projetos"],
                    percentual=percent,
                )
            )
        stats.sort(key=lambda s: (-s.bytes, s.nome.lower(), s.nome))
        return stats, total_bytes

    def _fetch_catalog(self) -> CatalogoSucesso:
        now = self._now()
        items = self.client.list_repos()
        repos: list[RepoData] = []
        for item in items:
            repos.append(self.client.fetch_repo(item))

        projects = [self._build_project(r) for r in repos]
        # sort by name case-insensitively
        projects.sort(key=lambda p: (p.name.casefold(), p.name))

        stats, total_bytes = self._build_stats(projects)
        consultado_em = _iso_utc(now)
        expira_em = _iso_utc(now + timedelta(seconds=self.settings.cache_ttl_seconds))
        return CatalogoSucesso(
            owner=self.settings.github_username,
            fonte="github" if self.settings.github_api_base.rstrip("/") in {"https://api.github.com", "https://api.github.com:443"} else "alternativa",
            projetos=projects,
            total=len(projects),
            linguagens=stats,
            total_bytes=total_bytes,
            cache=CacheInfo(estado="atual", consultado_em=consultado_em, expira_em=expira_em),
            aviso=None,
        )

    def _stale_from_cache(self, aviso: Falha) -> CatalogoSucesso:
        assert self._cache is not None
        base = self._cache.catalog.model_copy(deep=True)
        base.cache = CacheInfo(
            estado="desatualizado",
            consultado_em=_iso_utc(self._cache.consultado_em_dt),
            expira_em=_iso_utc(self._cache.expira_em_dt),
        )
        base.aviso = aviso
        return base

    def _failure_from_exception(self, exc: Exception) -> Falha:
        if isinstance(exc, GitHubRateLimit):
            return Falha(
                codigo="limite_github",
                mensagem="Limite de consultas do GitHub atingido.",
                tentar_em=exc.tentar_em,
            )
        # GitHubUnavailable or other
        return Falha(
            codigo="github_indisponivel",
            mensagem="GitHub indisponível no momento.",
            tentar_em=None,
        )

    def _is_blocked(self, now: datetime) -> bool:
        return self._blocked_until is not None and now < self._blocked_until

    def _is_failure_backoff(self, now: datetime) -> bool:
        return self._failure_retry_until is not None and now < self._failure_retry_until

    def _failure_retry_seconds(self) -> int:
        value = int(getattr(self.settings, "failure_retry_seconds", 30) or 30)
        return value if value > 0 else 30

    def get_catalog(self) -> tuple[int, CatalogoSucesso | dict[str, Any], dict[str, str]]:
        with self._lock:
            now = self._now()

            # Fresh cache
            if self._cache is not None and now < self._cache.expira_em_dt:
                cached = self._cache.catalog.model_copy(deep=True)
                cached.cache = CacheInfo(
                    estado="atual",
                    consultado_em=_iso_utc(self._cache.consultado_em_dt),
                    expira_em=_iso_utc(self._cache.expira_em_dt),
                )
                cached.aviso = None
                logger.info("catalogo cache=atual origem_consultada=false")
                return 200, cached, {}

            # Known rate-limit block: don't consult provider again
            if self._is_blocked(now) and self._last_rate_limit is not None:
                if self._cache is not None:
                    return 200, self._stale_from_cache(self._last_rate_limit), {}
                headers: dict[str, str] = {}
                # compute retry-after
                if self._last_rate_limit.tentar_em:
                    try:
                        dt = datetime.fromisoformat(self._last_rate_limit.tentar_em.replace("Z", "+00:00"))
                        seconds = max(0, int((dt - now).total_seconds()))
                        headers["Retry-After"] = str(seconds)
                    except Exception:
                        pass
                return 429, {"erro": self._last_rate_limit.model_dump()}, headers

            # Backoff curto após falha (evita martelar origem em 503/erros transitórios)
            if self._is_failure_backoff(now) and self._last_failure is not None:
                logger.info("catalogo espera cache=%s origem_consultada=false tentar_em=%s",
                            "desatualizado" if self._cache else "vazio", self._last_failure.tentar_em)
                if self._cache is not None:
                    return 200, self._stale_from_cache(self._last_failure), {}
                retry_after = max(0, math.ceil((self._failure_retry_until - now).total_seconds())) if self._failure_retry_until else self._failure_retry_seconds()
                headers = {"Retry-After": str(retry_after)}
                failure = self._last_failure
                if failure.tentar_em is None and self._failure_retry_until is not None:
                    failure = Falha(codigo=failure.codigo, mensagem=failure.mensagem, tentar_em=self._failure_retry_until.isoformat())
                return 503, {"erro": failure.model_dump()}, headers

            # Need refresh (expired or no cache)
            started = time.monotonic()
            try:
                if hasattr(self.client, "begin_collection"):
                    self.client.begin_collection()
                fresh = self._fetch_catalog()
            except Exception as exc:
                now = self._now()
                failure = self._failure_from_exception(exc)
                # register block if rate limited
                if isinstance(exc, GitHubRateLimit):
                    if exc.tentar_em:
                        try:
                            self._blocked_until = datetime.fromisoformat(exc.tentar_em.replace("Z", "+00:00"))
                        except Exception:
                            self._blocked_until = now + timedelta(seconds=exc.retry_after_seconds or 60)
                    else:
                        # Sem prazo conhecido do provedor: aplica espera curta limitada.
                        wait = exc.retry_after_seconds if exc.retry_after_seconds is not None else self._failure_retry_seconds()
                        self._blocked_until = now + timedelta(seconds=max(1, int(wait)))
                        failure = Falha(
                            codigo=failure.codigo,
                            mensagem=failure.mensagem,
                            tentar_em=_iso_utc(self._blocked_until),
                        )
                    self._last_rate_limit = failure
                    self._failure_retry_until = None
                    self._last_failure = None
                else:
                    # Falha transitória/indisponibilidade: espera curta antes de tentar de novo.
                    self._last_rate_limit = None
                    self._blocked_until = None
                    retry_seconds = self._failure_retry_seconds()
                    self._failure_retry_until = now + timedelta(seconds=retry_seconds)
                    self._last_failure = Falha(
                        codigo=failure.codigo,
                        mensagem=failure.mensagem,
                        tentar_em=self._failure_retry_until.isoformat(),
                    )
                    failure = self._last_failure

                logger.warning("catalogo falha=%s duracao_ms=%.1f cache=%s tentar_em=%s",
                               "timeout" if isinstance(exc, (GitHubTimeout, TimeoutError)) else failure.codigo,
                               (time.monotonic() - started) * 1000,
                               "desatualizado" if self._cache else "vazio", failure.tentar_em)
                if self._cache is not None:
                    return 200, self._stale_from_cache(failure), {}

                if failure.codigo == "limite_github":
                    headers = {}
                    if failure.tentar_em:
                        try:
                            dt = datetime.fromisoformat(failure.tentar_em.replace("Z", "+00:00"))
                            seconds = max(0, int((dt - now).total_seconds()))
                            headers["Retry-After"] = str(seconds)
                        except Exception:
                            pass
                    elif isinstance(exc, GitHubRateLimit) and exc.retry_after_seconds is not None:
                        headers["Retry-After"] = str(max(0, int(exc.retry_after_seconds)))
                    return 429, {"erro": failure.model_dump()}, headers

                headers = {}
                if self._failure_retry_until is not None:
                    headers["Retry-After"] = str(max(0, math.ceil((self._failure_retry_until - now).total_seconds())))
                return 503, {"erro": failure.model_dump()}, headers

            # success
            consultado_em_dt = now
            expira_em_dt = now + timedelta(seconds=self.settings.cache_ttl_seconds)
            # Use the timestamps from the built catalog (they match now)
            self._cache = CachedCatalog(
                catalog=fresh,
                consultado_em_dt=consultado_em_dt,
                expira_em_dt=expira_em_dt,
            )
            self._blocked_until = None
            self._last_rate_limit = None
            self._failure_retry_until = None
            self._last_failure = None
            logger.info("catalogo coleta=sucesso cache=atual projetos=%d duracao_ms=%.1f",
                        fresh.total, (time.monotonic() - started) * 1000)
            result = fresh.model_copy(deep=True)
            return 200, result, {}
