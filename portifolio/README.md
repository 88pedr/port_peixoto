# Portfólio de Pedro Henrique Peixoto Cardoso

Aplicação FastAPI com interface RPG em português. O catálogo consulta os repositórios públicos do proprietário configurado no GitHub. Os arquivos do navegador e a API são servidos na mesma origem. Os comandos abaixo são executados em `portifolio/`, a partir da raiz Git com `cd portifolio`.

## Execução local

Use Python 3.11 ou superior. Na primeira execução:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Para iniciar, quando a porta estiver livre:

```bash
.venv/bin/python -m uvicorn CORE.main:app --host 127.0.0.1 --port 8081
```

Abra [o portfólio local](http://localhost:8081/). Na máquina de desenvolvimento com o serviço ativo, consulte `systemctl --user status portfolio-local` e `journalctl --user -u portfolio-local`.

## Configuração

A aplicação tem padrões para uso anônimo. Para personalizar uma instalação local, copie `.env.example` para `.env` se o arquivo ainda não existir. As variáveis do processo têm precedência. Na hospedagem, injete o token opcional no runtime usando o gerenciador de segredos. Contatos em [APP/links.json](APP/links.json) e arquivos sob APP são públicos.

| Variável | Padrão | Função |
|---|---|---|
| `GITHUB_API_BASE` | `https://api.github.com` | Origem/base da API do GitHub (use o simulador local nos testes). |
| `GITHUB_USERNAME` | `88pedr` | Usuário do GitHub consultado. |
| `CACHE_TTL_SECONDS` | `900` | Duração do cache do catálogo (segundos). `0` força revalidação a cada consulta. |
| `GITHUB_TIMEOUT_SECONDS` | `10` | Timeout de **cada** requisição HTTP ao GitHub (segundos). |
| `GITHUB_MAX_PAGES` | `50` | Limite máximo de páginas na paginação da lista de repositórios. |
| `GITHUB_MAX_RESPONSE_BYTES` | `2000000` | Limite máximo de bytes lidos por resposta HTTP do GitHub. |
| `GITHUB_COLLECT_TIMEOUT_SECONDS` | `20` | Orçamento total de tempo de uma coleta completa (lista + detalhes + READMEs). |
| `FAILURE_RETRY_SECONDS` | `30` | Espera curta após falha transitória antes de consultar a origem novamente. |
| `EXPOSE_DOCS` | `false` | Expõe `/docs`, `/redoc` e `/openapi.json`. Padrão seguro: desativado. Em desenvolvimento local, use `true`. |
| `GITHUB_TOKEN` | *(vazio)* | Token opcional do GitHub; usado **só pelo backend** e enviado **exclusivamente** para `https://api.github.com` (HTTPS, porta 443). Nunca é enviado ao simulador/local nem ao navegador. |

## Hospedagem

Configure a pasta de build como `portifolio/`. O contêiner roda como usuário 10001 e escuta na porta definida por `PORT` (padrão 8000). Um único worker compartilha o cache em memória entre os visitantes desse processo. Para testar a imagem localmente em uma porta separada:

```bash
docker build -t portfolio-rpg .
docker run --rm --read-only -p 127.0.0.1:8082:8000 portfolio-rpg
```

Abra http://localhost:8082/. Em hospedagem Python, instale requirements.txt e use o comando de início a seguir atrás do proxy HTTPS da plataforma:

```bash
exec python -m uvicorn CORE.main:app --host 0.0.0.0 --port "${PORT:-8000}"
```

Configure no proxy limites de tráfego e concorrência para o catálogo, além de retenção e acesso aos logs. Use o GET da página inicial para verificar a saúde do processo. Uma consulta ao catálogo também verifica a integração de dados e pode consumir cota do GitHub.

## Interface e API

A entrada animada pode ser pulada e respeita a preferência por movimento reduzido. O som tem controle próprio. Na grade, use Tab ou setas para navegar e Enter para abrir os detalhes. A seta para a esquerda fecha os detalhes. A página de erro tem um caminho de volta ao início. A interceptação de atalhos de DevTools na interface é um comportamento visual; todo recurso enviado ao navegador é público.

- `GET /` entrega a página inicial. `APP/` fornece CSS, JS, contatos, fonte e página 404.
- `GET /api/v1/catalogo` retorna os projetos, proprietário, origem, rankings e validade do cache. Ao expirar, a próxima leitura atualiza os dados. Uma aba visível acompanha a expiração; ao voltar a uma aba oculta, ela reavalia o prazo.
- Uma falha de origem com cache anterior retorna HTTP 200, os últimos cartões íntegros e um aviso. Sem cache, a resposta é 503 para indisponibilidade ou 429 para limite. A aplicação informa quando tentar novamente.
- Os controles do simulador são exclusivos de QA. As rotas desconhecidas retornam 404; as de API recebem erro JSON e as de página recebem HTML.

## Diretórios e validação

| Caminho | Conteúdo |
|---|---|
| APP/ | Interface e recursos públicos, incluindo a licença da fonte em APP/fonts/OFL.txt |
| CORE/ | Rotas FastAPI, configuração, modelos de resposta, cliente GitHub e serviço de cache |
| tests/ | Simulador HTTP da origem para os ensaios locais |
| pesquisa/ | Inventário histórico e scripts de coleta e conferência |
| qa/ | Roteiro reproduzível, scripts de navegador, relatórios e evidências |
| arquitetura/ | Especificação do projeto |

A partir de `portifolio/`, confira a amostra com `python3 pesquisa/conferir.py`. Para testar no Chrome a falha por timeout, o cache e a recuperação, siga o [roteiro de QA](qa/roteiro.md). A dependência websockets é usada pelo teste de navegador e fica fora da imagem de execução.

```bash
.venv/bin/python -m pip install websockets
.venv/bin/python qa/validar_timeout.py
```
