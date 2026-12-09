from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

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


# Mount static files (css/js/fonts/images). This must come after API routes.
if STATIC_DIR.exists():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=False), name="static")
