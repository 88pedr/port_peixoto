from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .catalog_service import CatalogService
from .config import load_settings
from .models import CatalogoSucesso

settings = load_settings()
service = CatalogService(settings)

ROOT_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = ROOT_DIR / "static"

app = FastAPI(
    title="Portfólio RPG - Pedro Henrique Peixoto Cardoso",
    version="1.0.0",
    docs_url="/docs" if settings.expose_docs else None,
    redoc_url="/redoc" if settings.expose_docs else None,
    openapi_url="/openapi.json" if settings.expose_docs else None,
)


@app.get("/", include_in_schema=False)
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html", media_type="text/html; charset=utf-8")


@app.get("/api/v1/catalogo")
def get_catalogo() -> JSONResponse:
    status, payload, extra_headers = service.get_catalog()
    if isinstance(payload, CatalogoSucesso):
        content: Any = payload.model_dump()
    else:
        content = payload
    headers = {"Cache-Control": "no-store", **extra_headers}
    return JSONResponse(status_code=status, content=content, headers=headers)


@app.post("/api/v1/catalogo")
def post_catalogo() -> JSONResponse:
    return JSONResponse(
        status_code=405,
        content={"erro": {"codigo": "metodo_nao_permitido", "mensagem": "Método não permitido.", "tentar_em": None}},
        headers={"Cache-Control": "no-store", "Allow": "GET"},
    )


def _not_found_response(request: Request) -> JSONResponse | FileResponse:
    path = request.url.path
    if path.startswith("/api/"):
        return JSONResponse(
            status_code=404,
            content={"erro": {"codigo": "nao_encontrado", "mensagem": "Recurso não encontrado.", "tentar_em": None}},
            headers={"Cache-Control": "no-store"},
        )
    not_found = STATIC_DIR / "404.html"
    if not_found.exists():
        return FileResponse(not_found, status_code=404, media_type="text/html; charset=utf-8")
    return JSONResponse(
        status_code=404,
        content={"erro": {"codigo": "nao_encontrado", "mensagem": "Página não encontrada.", "tentar_em": None}},
        headers={"Cache-Control": "no-store"},
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404:
        return _not_found_response(request)
    return JSONResponse(
        status_code=exc.status_code,
        content={"erro": {"codigo": "erro_http", "mensagem": exc.detail or "Erro.", "tentar_em": None}},
        headers={"Cache-Control": "no-store"},
    )


@app.get("/{full_path:path}", include_in_schema=False)
def serve_static_or_404(full_path: str, request: Request):
    # Bloqueia path traversal e serve apenas arquivos reais de static/.
    candidate = (STATIC_DIR / full_path).resolve()
    static_root = STATIC_DIR.resolve()
    if candidate.is_file() and static_root in candidate.parents:
        return FileResponse(candidate)
    return _not_found_response(request)
