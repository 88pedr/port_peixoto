from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class CacheInfo(BaseModel):
    estado: Literal["atual", "desatualizado"]
    consultado_em: str
    expira_em: str


class Projeto(BaseModel):
    name: str
    html_url: str
    fork: bool
    description: str | None
    resumo: str
    origem_resumo: Literal["descricao", "readme", "lacuna"]
    fonte_resumo: str | None
    languages: dict[str, int]


class Estatistica(BaseModel):
    nome: str
    bytes: int = Field(ge=0)
    projetos: int = Field(ge=0)
    percentual: float


class Falha(BaseModel):
    codigo: Literal["github_indisponivel", "limite_github"]
    mensagem: str
    tentar_em: str | None


class CatalogoSucesso(BaseModel):
    owner: str
    fonte: Literal["github", "alternativa"]
    projetos: list[Projeto]
    total: int = Field(ge=0)
    linguagens: list[Estatistica]
    total_bytes: int = Field(ge=0)
    cache: CacheInfo
    aviso: Falha | None


class ErroResposta(BaseModel):
    erro: Falha
