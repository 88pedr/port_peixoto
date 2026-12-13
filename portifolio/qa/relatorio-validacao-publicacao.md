# Relatorio de validacao de publicacao

> Registro histórico. Para reproduzir hoje, use [CORE](../CORE/), [APP](../APP/) e o [roteiro atual](roteiro.md). Os comandos e caminhos abaixo pertencem à versão ensaiada.

## Parecer

**Pronto para o Git, com validacao nativa concluida. Docker nao concluido neste ambiente por falta de acesso ao daemon Docker.**

Os conteudos publicaveis foram validados em copia temporaria com repositorio Git. A execucao nativa passou pela pagina inicial e pelo catalogo controlado com paginacao. O token ficticio nao apareceu no HTML, nos recursos estaticos ou no catalogo, e o simulador instrumentado nao recebeu Authorization.

Nao foram realizadas publicacao no GitHub, deploy ou alteracao de conteudo audiovisual. Os criterios audiovisuais permanecem inconclusivos: sincronizacao entre corte e impacto dentro de 80 ms e reproducao em saida fisica.

## Copia limpa e conteudo do Git

Foi criado o repositorio temporario `/home/pedro_peixoto/Area de trabalho/agentes/.qa-validation` dentro do diretorio permitido. A copia recebeu os arquivos do projeto sem `.git`, `.env`, caches ou artefatos locais; foi criado um `.env` ficticio apenas na area temporaria.

Comandos efetivos:

```bash
git -C .qa-validation init
git -C .qa-validation add -A
git -C .qa-validation ls-files
git -C .qa-validation check-ignore -v --no-index .env .env.example qa/dados_referencia.json
python3 -m json.tool .qa-validation/qa/dados_referencia.json
```

Resultados:

- `.env.example`: rastreado na copia temporaria.
- `qa/dados_referencia.json`: rastreado na copia temporaria.
- `.env`: nao rastreado e excluido pelo `.gitignore`.
- Caches locais: excluidos pelas regras existentes.
- A amostra contem `Automacao para formatacao na bancada` em `description/resumo` de `automation_for_windows`.
- Os contatos pessoais sao tipos de link `mailto`, `tel`, `https://wa.me/`, `https://www.linkedin.com/in/` e `https://github.com/`, sem contatos pessoais literais duplicados no JSON.

## Execucao nativa

O ambiente nao trazia `pip` nem `python3-venv`; foi usado `get-pip.py` e um diretivel `.deps` dentro da copia temporaria. A inicializacao nativa foi feita em porta isolada.

Comandos efetivos:

```bash
curl -fsSLo get-pip.py https://bootstrap.pypa.io/get-pip.py
python3 get-pip.py --quiet --target .deps
PYTHONPATH=.deps python3 -m pip install --quiet --target .deps -r requirements.txt
PYTHONPATH=.deps python3 -m py_compile backend/*.py tests/*.py
PYTHONPATH=.deps python3 -m tests.github_stub --host 127.0.0.1 --port 8012
PYTHONPATH=.deps GITHUB_API_BASE=http://127.0.0.1:8012 GITHUB_TOKEN=fake-validation-token CACHE_TTL_SECONDS=2 python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
curl -sS -X PUT --data 'amostra' http://127.0.0.1:8012/cenario
curl -i http://127.0.0.1:8001/
curl -i http://127.0.0.1:8001/api/v1/catalogo
curl -sS http://127.0.0.1:8012/__calls__
```

Resultados:

- `GET /`: HTTP 200.
- `GET /api/v1/catalogo`: HTTP 200.
- Catalogo: 10 projetos.
- Paginacao: o simulador recebeu `per_page=100` e uma segunda chamada com `page=2`.
- Cache do catalogo: estado atual.
- O simulador instrumentado registrou `Authorization: null` em todas as chamadas.
- O token ficticio `fake-validation-token` nao foi encontrado no HTML servido, no JSON do catalogo ou nos recursos estaticos.

## Execucao em Docker

Comando efetivo:

```bash
docker build -t portfolio-rpg-validation .
```

Resultado bloqueado: `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock`.

Verificacoes nao concluidas por esse bloqueio:

- UID efetivo do processo da aplicacao no contêiner.
- Execucao com `PORT=10000`.
- Teste HTTP da pagina e do catalogo no contêiner.
- Inspecao da imagem e das camadas.
- Confirmacao direta de `.env`, credenciais e artefatos locais na imagem.

As regras estaticas foram verificadas em disco: `.dockerignore` exclui `.env` e `.env.*`, com excecao de `.env.example`; o Dockerfile copia apenas `backend/`, `static/` e `requirements.txt`, define `USER appuser` e respeita `PORT`. Isso nao substitui a inspeção runtime da imagem.

## Conteudo servido ao navegador

- Token usado: somente `fake-validation-token`.
- Presenca no HTML: nao encontrada.
- Presenca nos recursos estaticos: nao encontrada.
- Presenca na resposta do catalogo: nao encontrada.
- Presenca de `Authorization` no simulador: ausente em todas as chamadas registradas.

## Criterios inconclusivos

- Sincronizacao entre corte e impacto dentro de 80 ms: inconclusivo.
- Reproducao em saida fisica: inconclusivo.
