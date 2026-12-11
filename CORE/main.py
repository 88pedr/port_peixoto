from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import HTTPException
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from .catalog_service import CatalogService
from .config import load_settings
from .models import CatalogoSucesso

settings = load_settings()
service = CatalogService(settings)

ROOT_DIR = Path(__file__).resolve().parent.parent
APP_DIR = ROOT_DIR / "APP"

app = FastAPI(
    title="Portfólio RPG - Pedro Henrique Peixoto Cardoso",
    version="1.0.0",
    docs_url="/docs" if settings.expose_docs else None,
    redoc_url="/redoc" if settings.expose_docs else None,
    openapi_url="/openapi.json" if settings.expose_docs else None,
)


class _SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):  # type: ignore[override]
        response = await call_next(request)
        # Política de referência restritiva (não envia URL completa para origens externas).
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        # Hardening básico.
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response


app.add_middleware(_SecurityHeadersMiddleware)


def _arquivo_404() -> Path:
    return APP_DIR / "404.html"


def _resposta_404(request: Request) -> HTMLResponse | JSONResponse:
    path = request.url.path
    if path.startswith("/api/"):
        return JSONResponse(
            status_code=404,
            content={"erro": {"codigo": "nao_encontrado", "mensagem": "Recurso não encontrado.", "tentar_em": None}},
            headers={"Cache-Control": "no-store"},
        )
    pagina = _arquivo_404()
    if pagina.exists():
        return HTMLResponse(status_code=404, content=pagina.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})
    return HTMLResponse(status_code=404, content="404 - Página não encontrada", headers={"Cache-Control": "no-store"})


@app.exception_handler(404)
async def not_found_handler(request: Request, exc: HTTPException) -> HTMLResponse | JSONResponse:
    return _resposta_404(request)


@app.exception_handler(405)
async def method_not_allowed_handler(request: Request, exc: HTTPException) -> JSONResponse:
    headers = {"Cache-Control": "no-store"}
    if exc.headers:
        headers.update(exc.headers)
    return JSONResponse(
        status_code=405,
        content={"erro": {"codigo": "metodo_nao_permitido", "mensagem": "Método não permitido.", "tentar_em": None}},
        headers=headers,
    )


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(APP_DIR / "index.html", media_type="text/html; charset=utf-8")


@app.get("/404", include_in_schema=False)
def pagina_404() -> HTMLResponse:
    pagina = _arquivo_404()
    if pagina.exists():
        return HTMLResponse(status_code=404, content=pagina.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})
    return HTMLResponse(status_code=404, content="404 - Página não encontrada", headers={"Cache-Control": "no-store"})


@app.get("/api/v1/catalogo")
def get_catalogo() -> JSONResponse:
    status, payload, extra_headers = service.get_catalog()
    if isinstance(payload, CatalogoSucesso):
        content: Any = payload.model_dump()
    else:
        content = payload
    headers = {"Cache-Control": "no-store", **extra_headers}
    return JSONResponse(status_code=status, content=content, headers=headers)


class _AppStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):  # type: ignore[override]
        response = await super().get_response(path, scope)
        if response.status_code == 404:
            pagina = _arquivo_404()
            if pagina.exists():
                return HTMLResponse(status_code=404, content=pagina.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})
        return response


# Mount static files (css/js/fonts/images/json). This must come after API routes.
if APP_DIR.exists():
    app.mount("/", _AppStaticFiles(directory=str(APP_DIR), html=False), name="app")
