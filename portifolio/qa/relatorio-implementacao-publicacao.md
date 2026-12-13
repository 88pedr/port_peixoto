# Relatório de implementação — preparação para GitHub e hospedagem web

> Registro histórico. Para reproduzir hoje, use [CORE](../CORE/), [APP](../APP/) e o [roteiro atual](roteiro.md). Os comandos e caminhos abaixo pertencem à versão ensaiada.

## Escopo
Implementação da etapa 2 (portabilidade e proteção de arquivos locais) com base no diagnóstico:
- Diagnóstico (fonte): `/home/pedro_peixoto/.config/maestro/group-chats/d82cc2ba-52a8-475d-bf03-c9974b822309/workflow-runs/32dabf64-708c-4892-8cca-5666f1aaf2f9/auditoria/codex-mestre-7980b6133ad5.md`
- Repositório alvo: `/home/pedro_peixoto/Área de trabalho/agentes` (sem publicação/deploy)

## Estado do Git / índice (confirmado em disco)
- `git status --short` → `fatal: not a git repository` (a pasta **não** é repositório Git; **não há índice nem arquivos rastreados**).
- Nenhum `.env` local existe na raiz (`.env` ausente). Apenas `.env.example` está presente.
- Conclusão: regras de ignore foram criadas antes do primeiro commit; não há risco de “desrastrear” arquivo sensível nesta cópia.

## Arquivos alterados/criados (caminhos)
- `.gitignore` (novo)
- `.dockerignore` (novo)
- `Dockerfile` (novo)
- `.env.example` (mantido publicável; já alinhado às 5 variáveis do backend — conteúdo preservado)
- `requirements.txt` (adicionado `python-dotenv>=1.0.1,<2.0.0`)
- `backend/config.py` (carrega `.env` da raiz com `override=False`; não sobrescreve variáveis do ambiente)
- `backend/github_client.py` (token restrito à API oficial; paginação/redirecionamentos protegidos)
- `qa/dados_referencia.json` (correção de descrição + contatos pessoais literais substituídos por tipos de link)
- `qa/relatorio-validacao-local.md` (sanitização pontual de caminho local/ID de agente por placeholders portáveis; resultados/limitações preservados)
- `README.md` (instruções nativas, variáveis, Docker e consulta com dados controlados)

## Confirmações solicitadas

### 1) `.gitignore` / publicação do `.env.example` e do JSON de QA
- `.gitignore` exclui segredo local: regras `.env` e `.env.*` presentes.
- `.gitignore` permite versionar o modelo: exceção `!.env.example` presente.
- `.gitignore` **não** ignora `qa/dados_referencia.json` nem `*.json` (nenhuma regra `*.json`).
- `.dockerignore` também exclui `.env`/`.env.*` (com `!.env.example`) e exclui artefatos locais (git, caches, `.maestro/`, perfis QA, `qa/`, `tests/`, etc.), mantendo fora da imagem os segredos e o material de QA.

### 2) `qa/dados_referencia.json` (decisão + alterações)
- Decisão: **manter versionado** (referência de QA usada pelo roteiro humano `qa/roteiro.md`; sem gerador automático/consumidor no código). Não deve ir para ignore.
- Alteração de descrição (acentuação corrigida para bater com a amostra): `automation_for_windows.description/resumo` = `"Automação para formatação na bancada"`.
- Contatos pessoais duplicados (literais) substituídos por **tipos de link** a conferir (sem PII literal): `email` → tipo `mailto`; `telefone` → tipo `tel`; `whatsapp` → tipo `https://wa.me/`; `linkedin` → tipo `https://www.linkedin.com/in/`; `github` → tipo `https://github.com/` (com observação de conferência).

### 3) README (`.env` local, carregamento, variáveis de hospedagem)
- Criação do `.env` na raiz **sem sobrescrever** arquivo existente: `[ -f .env ] || cp .env.example .env`.
- Carregamento na execução nativa: comando usa `--env-file .env`; o app também carrega `.env` da raiz no startup com `override=False` (variáveis do ambiente/plataforma prevalecem).
- Variáveis documentadas (as 5 lidas pelo backend): `GITHUB_API_BASE`, `GITHUB_USERNAME`, `CACHE_TTL_SECONDS` (900), `GITHUB_TIMEOUT_SECONDS` (10), `GITHUB_TOKEN` (opcional, vazio; só backend; **exclusivamente** `https://api.github.com` HTTPS padrão). Valores de hospedagem devem ser injetados pelo painel/segredos da plataforma; `PORT` é a porta HTTP da hospedagem (não faz parte dessas 5).

### 4) Dockerfile / `.dockerignore` (o que incorpora, exclui, usuário, porta)
- **Incorpora (runtime):** copia apenas `requirements.txt`, `backend/` e `static/` (`COPY backend ./backend`, `COPY static ./static`) sobre base `python:3.12-slim`; instala deps com `pip --no-cache-dir`.
- **Exclui (contexto):** `.dockerignore` remove `.git`, `.env`/`.env.*` (mantém só `.env.example` como exceção de regra), caches Python/venv, `.maestro/`, perfis QA, `qa/`, `arquitetura/`, `pesquisa/`, `tests/`, `README.md`, logs.
- **Usuário sem privilégios:** cria `appuser` (`useradd --create-home --shell /usr/sbin/nologin`) e define `USER appuser`.
- **Porta da hospedagem:** escuta em `0.0.0.0` e usa `PORT` com padrão 8000: `CMD ["sh", "-c", "python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]` (`EXPOSE 8000`).

### 5) Correção de segurança do token (confirmada)
- `backend/github_client.py`: token só é anexado quando a URL é `https://api.github.com` na porta HTTPS padrão (443). Origem configurável (`GITHUB_API_BASE`) permanece para consultas sem credencial; paginação (`Link`) e redirecionamentos continuam restritos à origem confiável e redirecionamento para origem não confiável é bloqueado (sem vazar `Authorization`). Download de README sem token e apenas para destinos permitidos.

## Comandos exatos do README

### Iniciar aplicação nativamente (localhost)
```bash
# 1) (Opcional) criar e ativar ambiente virtual
python3 -m venv .venv
source .venv/bin/activate

# 2) Instalar dependências
pip install -r requirements.txt

# 3) (Opcional) criar .env local na raiz (NÃO sobrescreve se já existir)
[ -f .env ] || cp .env.example .env
# edite .env se quiser usar token do GitHub ou ajustar TTL/cache/timeout

# 4) Iniciar a aplicação (carrega .env da raiz via --env-file)
python3 -m uvicorn backend.main:app --env-file .env --host 127.0.0.1 --port 8000
```

### Construir e executar o contêiner
```bash
# Construir a imagem
docker build -t portfolio-rpg .

# Executar localmente (publicando a porta apenas no loopback)
docker run --rm -p 127.0.0.1:8000:8000 --env-file .env portfolio-rpg
```
```bash
# Simular hospedagem que define a porta (ex.: 10000)
docker run --rm -p 127.0.0.1:10000:10000 -e PORT=10000 --env-file .env portfolio-rpg
# aplicação em http://localhost:10000/
```

### Consultar o catálogo com o simulador (dados controlados)
```bash
# Terminal 1: simulador do GitHub
python3 -m tests.github_stub --host 127.0.0.1 --port 8011
```
```bash
# Terminal 2: backend apontando para o simulador (TTL curto para testes)
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
```bash
# Terminal 3: controlar cenários e consultar API
curl -sS -X PUT --data 'amostra' http://localhost:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo

curl -sS -X PUT --data 'indisponivel' http://localhost:8011/cenario
sleep 2.1
curl -i http://localhost:8000/api/v1/catalogo
```

## Comandos efetivamente executados (nesta implementação/verificação)
- `sed -n '1,220p' .../auditoria/codex-mestre-7980b6133ad5.md` (leitura do diagnóstico).
- Inspeção do projeto: `ls`, `git rev-parse/git status`, leitura de `backend/*`, `tests/github_stub.py`, `qa/*`, `README.md`, `.env.example`, `requirements.txt`.
- Edições/criação de arquivos: `.gitignore`, `.dockerignore`, `Dockerfile`, `requirements.txt`, `backend/config.py`, `backend/github_client.py`, `qa/dados_referencia.json`, `qa/relatorio-validacao-local.md`, `README.md`, este relatório.
- `python3 -m py_compile backend/config.py backend/github_client.py backend/catalog_service.py backend/main.py backend/models.py tests/github_stub.py` → **OK**.
- Smoke test local (stdlib + stub real `tests.github_stub`, cenário `amostra`, base local): paginação/listagem/README/linguagens → **10 repos**, README presente, `C=69771`; destinos permitidos validados (`evil.example.com` bloqueado, `raw.githubusercontent.com` permitido).
- Verificação da correção do token (token fictício, **valor não registrado**; transporte local/simulado): base local com token fictício → **10** repos, **3** requisições capturadas, `Authorization` presente em **0**; seleção de cabeçalho para `https://api.github.com/...` indicou envio (Bearer) **sem tráfego real**; outras origens (127.0.0.1, localhost, evil, lookalike, http, porta 8443) → `Authorization` **não** enviado; stub real `amostra` com token fictício → **10** projetos (`automation_for_windows` … `study-of-the-PYTHON-linguage`).
- Confirmações em disco: `git status` (não-repo), ausência de `.env`, presença de `.env.example/.gitignore/.dockerignore/Dockerfile`, checagem das regras do `.gitignore`, inspeção de `Dockerfile`/`.dockerignore`/README/JSON.

**Não executados:** build Docker, execução de contêiner, `git init/add/commit/push`, publicação no GitHub, deploy. (Comandos Docker/execução nativa/simulador estão documentados acima e prontos para execução local.)
