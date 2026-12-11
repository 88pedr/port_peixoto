from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:
    from dotenv import load_dotenv
except Exception:  # python-dotenv não instalado; variáveis devem vir do ambiente
    load_dotenv = None


# Carrega .env da raiz do projeto sem sobrescrever variáveis já definidas
# (na hospedagem, as variáveis vêm do ambiente/plataforma).
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
if load_dotenv is not None:
    load_dotenv(_PROJECT_ROOT / ".env", override=False)


@dataclass(frozen=True)
class Settings:
    github_api_base: str
    github_username: str
    cache_ttl_seconds: int
    github_token: str | None
    request_timeout_seconds: float
    github_max_pages: int
    github_max_response_bytes: int
    github_collect_timeout_seconds: float
    failure_retry_seconds: int
    expose_docs: bool


def _env_int(name: str, default: int, *, minimum: int = 0) -> int:
    raw = os.getenv(name, str(default)).strip()
    try:
        value = int(raw)
    except ValueError:
        value = default
    if value < minimum:
        value = default
    return value


def _env_float(name: str, default: float, *, minimum_exclusive: float = 0.0) -> float:
    raw = os.getenv(name, str(default)).strip()
    try:
        value = float(raw)
    except ValueError:
        value = default
    if value <= minimum_exclusive:
        value = default
    return value


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    return default


def load_settings() -> Settings:
    ttl = _env_int("CACHE_TTL_SECONDS", 900, minimum=0)
    timeout = _env_float("GITHUB_TIMEOUT_SECONDS", 10.0, minimum_exclusive=0.0)
    max_pages = _env_int("GITHUB_MAX_PAGES", 50, minimum=1)
    max_response_bytes = _env_int("GITHUB_MAX_RESPONSE_BYTES", 2_000_000, minimum=1024)
    collect_timeout = _env_float("GITHUB_COLLECT_TIMEOUT_SECONDS", 20.0, minimum_exclusive=0.0)
    failure_retry_seconds = _env_int("FAILURE_RETRY_SECONDS", 30, minimum=1)
    # Padrão seguro para publicação: docs desativadas. Ative localmente com EXPOSE_DOCS=true.
    expose_docs = _env_bool("EXPOSE_DOCS", False)

    token = os.getenv("GITHUB_TOKEN", "").strip() or None
    base = os.getenv("GITHUB_API_BASE", "https://api.github.com").strip().rstrip("/")
    if not base:
        base = "https://api.github.com"

    return Settings(
        github_api_base=base,
        github_username=os.getenv("GITHUB_USERNAME", "88pedr").strip() or "88pedr",
        cache_ttl_seconds=ttl,
        github_token=token,
        request_timeout_seconds=timeout,
        github_max_pages=max_pages,
        github_max_response_bytes=max_response_bytes,
        github_collect_timeout_seconds=collect_timeout,
        failure_retry_seconds=failure_retry_seconds,
        expose_docs=expose_docs,
    )
