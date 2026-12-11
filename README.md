# Portfólio RPG 8-bit — Pedro Henrique Peixoto Cardoso

Aplicação web local (FastAPI + HTML/CSS/JS) que apresenta o portfólio de Pedro Henrique Peixoto Cardoso com estética retrô 8-bit/RPG, entrada automática com corte pixelado (Canvas + Web Audio) e catálogo dinâmico de repositórios públicos do GitHub.

- **Aplicação (backend/lógica):** `CORE/main.py` (FastAPI, GitHub, tratamento de dados)
- **Interface (frontend):** `APP/index.html`, `APP/styles.css`, `APP/app.js`, `APP/links.json`
- **Simulador local do GitHub (para QA):** `tests/github_stub.py`
- **Especificação:** `arquitetura/especificacao.md`
- **Inventário de referência:** `pesquisa/inventario.json`

## Como instalar e iniciar (localhost)

Pré-requisito: Python 3.10+.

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
.venv/bin/python -m uvicorn CORE.main:app --env-file .env --host 127.0.0.1 --port 8000
```

Abra: **http://localhost:8000**

> Observação: a aplicação também carrega `.env` da raiz automaticamente no startup (sem sobrescrever variáveis já definidas no ambiente). Em hospedagem, prefira injetar as variáveis pela plataforma; não inclua `.env` na imagem nem no repositório.

### Editar os links de contato

Edite [`APP/links.json`](APP/links.json) e substitua o endereço entre aspas na entrada desejada. Para mudar o perfil do LinkedIn, altere somente o valor de `"linkedin"`. Mantenha o prefixo `mailto:` no e-mail e `tel:` no telefone. Salve e recarregue a página para ver a alteração.

### Conferir um repositório recém-publicado

Na seção **Projetos**, confira o proprietário, a origem **GitHub** e o nome do cartão. **Fonte alternativa** indica que o backend usa outro provedor, como o simulador de QA. O simulador lê a amostra histórica de `pesquisa/inventario.json` apenas em QA. A execução normal monta o JSON da rota com a API pública do GitHub. `qa/dados_referencia.json` registra os resultados esperados dos testes. Para usar o GitHub enquanto o QA ocupa a porta 8000, execute a partir da raiz, no ambiente Python do projeto:

```bash
GITHUB_API_BASE=https://api.github.com .venv/bin/python -m uvicorn CORE.main:app --host 127.0.0.1 --port 8080
```

Abra http://localhost:8080/#projetos. A aba visível reconsulta ao vencer o cache do servidor (15 minutos por padrão). Ao voltar de outra aba, consulta se o prazo venceu ou aguarda o restante. Uma falha mantém o aviso e permite nova tentativa. TTL zero deixa a atualização sob demanda. Nenhum clique força a invalidação do cache no servidor.

### Variáveis de ambiente (backend)

O `.env.example` lista as variáveis lidas pelo backend (todas têm padrão seguro; o token é opcional):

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

Em produção/hospedagem, defina essas variáveis no painel/segredos da plataforma (não no código). `PORT` é a porta HTTP fornecida pela hospedagem (o contêiner a respeita); host/porta do Uvicorn não fazem parte dessas variáveis.

## Execução em contêiner (Docker)

O Dockerfile empacota apenas `CORE/`, `APP/` e `requirements.txt`, executa como usuário sem privilégios e aceita a porta da hospedagem via `PORT` (padrão 8000).

```bash
# Construir a imagem
docker build -t portfolio-rpg .

# Executar localmente (publicando a porta apenas no loopback)
docker run --rm -p 127.0.0.1:8000:8000 --env-file .env portfolio-rpg
```

Abra: **http://localhost:8000**

Para simular uma hospedagem que define a porta (ex.: 10000):

```bash
docker run --rm -p 127.0.0.1:10000:10000 -e PORT=10000 --env-file .env portfolio-rpg
# aplicação em http://localhost:10000/
```

> Segurança/portabilidade: não copie `.env` para dentro da imagem (o `.dockerignore` já o exclui). Passe configurações com `--env-file .env` (local) ou variáveis/segredos da plataforma (hospedagem). O token do GitHub, quando usado, fica só no ambiente do backend e só é enviado à API oficial (`https://api.github.com`, HTTPS, porta 443); nunca ao simulador/local nem ao navegador. O simulador (`tests/`) e os dados de QA não entram na imagem.


## Estrutura (CORE / APP)

- `CORE/` — backend FastAPI, integração com GitHub e tratamento de dados (lógica/serviço).
- `APP/` — frontend estático (HTML, CSS, JS, fontes e `links.json` público).
- `backend/` — shim de compatibilidade que importa de `CORE/` (para comandos/testes antigos).
- `.env` fica na raiz do projeto (não é servido pelo frontend e é ignorado pelo Docker).

## Página 404 e atalho de DevTools

- A rota `/404` (e qualquer rota desconhecida) retorna a página `APP/404.html` com **status HTTP 404**.
- Na página principal, atalhos comuns de DevTools (F12, Ctrl+Shift+I/J/C/K, Cmd+Opt+I/J/C/U) são interceptados quando o evento chega à página e a navegação é redirecionada para `/404?src=devtools` (navegação nova, sem recarregar em loop).
- **Limites (boa-fé):** não bloqueia abertura pelo menu do navegador, não detecta tamanho da janela e não impede inspeção por quem usar outros meios. É uma barreira superficial, não controle de segurança.

## Privacidade (resumo operacional)

- A página usa `sessionStorage` para estado de navegação/introdução na aba (sem envio ao backend pelo código do frontend).
- O backend consulta a API pública do GitHub para montar o catálogo; token opcional fica só no servidor.
- Contatos/links externos abrem serviços de terceiros sob políticas deles.
- Logs de acesso (IP/rota/horário) dependem do servidor/proxy/hospedagem: defina retenção e acesso antes da publicação pública.
- Pendências que dependem do proprietário/hospedagem: identidade do controlador, canal formal para titulares, base jurídica por finalidade, prazo de retenção, revisão dos contatos/conteúdo republicado e configuração real de logs/HTTPS/proxy.
## Comportamento da entrada (revisão)

- **Sem botão Start.** A entrada é automática e dispara uma única vez quando os **recursos visuais estão prontos** e o **catálogo já mostra projetos, lista vazia ou mensagem de erro**.
- **Sequência (movimento normal):** Pedro (avatar pixelado original com crachá de TI) aparece em repouso/preparação, faz um **único corte diagonal**; o impacto sonoro é agendado no **primeiro quadro em que a diagonal aparece completa**; as duas metades da tela se afastam e revelam o portfólio.
- **Movimento reduzido (`prefers-reduced-motion: reduce`):** revela o conteúdo diretamente, sem corte, sem deslocamento e sem impacto.
- **Áudio:** Web Audio sintetiza impacto + trilha chiptune original (uma única instância). O controle **Silenciar/Ativar som** fica sempre visível.
  - Se o áudio estiver **bloqueado** (autoplay/política do navegador), a animação segue e a UI mostra **"Som bloqueado pelo navegador"** com botão **Ativar som**.
  - Se a ativação falhar ou o contexto continuar suspenso/indisponível, a UI mostra **"Som indisponível"** e mantém **Ativar som** para nova tentativa.
  - O som só é indicado como ativo quando o `AudioContext` está em execução.
- **Navegação/retorno (caminho escolhido):** os links "Abrir no GitHub" abrem na **mesma aba** (link real, sem interceptação), preservando o histórico do navegador. Antes de sair, a aplicação salva no `history.state`/`sessionStorage` o **fragmento**, a **posição de rolagem** e o **cartão/link focado**. Ao voltar (incluindo bfcache), o catálogo é recarregado e o estado é restaurado (foco sem rolagem forçada). A entrada **não se repete** na mesma sessão da aba.

## Reprodução/QA (simulador local)

Os comandos abaixo seguem a especificação (rodar a partir da raiz do projeto).

```bash
# Conferir inventário (pesquisa)
python3 pesquisa/conferir.py
```

```bash
# Terminal 1: simulador do GitHub
python3 -m tests.github_stub --host 127.0.0.1 --port 8011
```

```bash
# Terminal 2: backend apontando para o simulador (TTL curto para testes)
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 python3 -m uvicorn CORE.main:app --host 127.0.0.1 --port 8000
```

```bash
# Terminal 3: controlar cenários e consultar API
curl -sS -X PUT --data 'amostra' http://localhost:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo

curl -sS -X PUT --data 'indisponivel' http://localhost:8011/cenario
sleep 2.1
curl -i http://localhost:8000/api/v1/catalogo
```

Cenários aceitos pelo simulador (`PUT /cenario`): `amostra`, `vazio`, `indisponivel`, `limite`, `fork`, `parcial`.
O simulador também expõe `GET /__calls__` para inspecionar as chamadas recebidas (útil para validar paginação e cache).

### Passos para reproduzir os estados pedidos

**Primeira abertura (entrada automática):**
1. Inicie stub + backend (acima) e abra `http://localhost:8000/` em uma sessão nova.
2. Sem clicar ou teclar, confira que a tela mostra “BEM VINDO AO MEU DOMINIO” e que a entrada dispara sozinha após o catálogo renderizar.
3. (Debug/QA) `window.__portfolio.visualEvents` e `window.__portfolio.audioEvents` registram `impacto-corte` e o agendamento do impacto.

**Catálogo lento / com falha (para validar “só abre quando pronto”):**
- Falha fria: `curl -sS -X PUT --data 'indisponivel' http://127.0.0.1:8011/cenario` e reinicie o backend (cache frio). A entrada só ocorre quando a mensagem de erro do catálogo estiver renderizada.
- Vazio: `PUT /cenario` = `vazio` (reinicie backend para cache frio) — entrada ocorre com estado vazio.
- Limite: `PUT /cenario` = `limite` (cache frio) — entrada ocorre com erro 429 renderizado.

**Catálogo lento com resposta bem-sucedida (atraso de 5s, uma vez, só no `GET /api/v1/catalogo` ao navegador):**
1. Inicie o simulador no cenário `amostra` e o backend em uma porta interna (ex.: `8001`), com cache limpo:
   ```bash
   python3 -m tests.github_stub --host 127.0.0.1 --port 8011
   curl -sS -X PUT --data 'amostra' http://localhost:8011/cenario

   GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 \
     python3 -m uvicorn CORE.main:app --host 127.0.0.1 --port 8001
   ```
2. Em outro terminal, **aplique o atraso (uma vez)** com um proxy local em `8000` que atrasa apenas o primeiro `GET /api/v1/catalogo` por 5 segundos e encaminha o restante para `8001`:
   ```bash
   cat > /tmp/delay_catalogo_once.py << 'PY'
   import http.server, urllib.request, sys, time, threading
   LISTEN_PORT, TARGET, DELAY, PATH = int(sys.argv[1]), sys.argv[2], float(sys.argv[3]), sys.argv[4]
   lock, delayed = threading.Lock(), {'done': False}
   class H(http.server.BaseHTTPRequestHandler):
       def log_message(self, *a): pass
       def do_GET(self): self._proxy()
       def do_POST(self): self._proxy()
       def _proxy(self):
           do_delay = False
           if self.command == 'GET' and self.path.split('?', 1)[0] == PATH:
               with lock:
                   if not delayed['done']:
                       delayed['done'] = True
                       do_delay = True
           if do_delay:
               time.sleep(DELAY)
           url = TARGET + self.path
           body = self.rfile.read(int(self.headers.get('Content-Length', 0) or 0)) if int(self.headers.get('Content-Length', 0) or 0) > 0 else None
           req = urllib.request.Request(url, data=body, method=self.command)
           for k, v in self.headers.items():
               if k.lower() not in {'host', 'connection', 'content-length'}:
                   req.add_header(k, v)
           try:
               with urllib.request.urlopen(req, timeout=30) as resp:
                   data, status, headers = resp.read(), resp.status, list(resp.headers.items())
           except urllib.error.HTTPError as e:
               data, status, headers = e.read(), e.code, list(e.headers.items())
           self.send_response(status)
           for k, v in headers:
               if k.lower() not in {'transfer-encoding', 'connection', 'content-length'}:
                   self.send_header(k, v)
           self.send_header('Content-Length', str(len(data)))
           self.end_headers(); self.wfile.write(data)
   class S(http.server.ThreadingHTTPServer):
       allow_reuse_address = True
   if __name__ == '__main__':
       S(('127.0.0.1', LISTEN_PORT), H).serve_forever()
   PY
   python3 /tmp/delay_catalogo_once.py 8000 http://127.0.0.1:8001 5.0 /api/v1/catalogo
   ```
3. Abra `http://localhost:8000/` em uma **sessão nova** (janela privada/novo contexto), com movimento padrão (sem `prefers-reduced-motion`). **Não clique nem pressione teclas.**
   - Enquanto a resposta do catálogo está pendente (~5s), a tela mostra **“BEM VINDO AO MEU DOMINIO”** (overlay visível, nenhum cartão renderizado, entrada não iniciada).
   - Quando o `GET /api/v1/catalogo` retorna `200`, os **10 cartões** já estão no DOM e só então o personagem executa **um único corte** (a entrada dispara uma vez).
4. Confirmação (DevTools Console, nomes atuais do código):
   ```js
   document.querySelectorAll('.projeto-card').length // 10
   window.__portfolio.getState() // catalogReady/hasCatalog true, entryStarted/entered conforme fase
   window.__portfolio.lifecycleEvents.map(e => e.label) // inclui 'catalogo-pronto' e 'entrada-iniciada' (uma vez)
   window.__portfolio.visualEvents.map(e => e.label)    // inclui 'impacto-corte' (uma vez)
   window.__portfolio.audioEvents.map(e => e.label)     // inclui 'impacto' (uma vez)
   ```
5. **Remover o atraso / restaurar:** pare o proxy (`Ctrl+C` no terminal do proxy) e o backend da porta `8001`; suba o backend novamente na porta `8000` (comando padrão da seção “Como instalar e iniciar”). O atraso era de uso único; para repetir o teste, reinicie o proxy e use uma nova sessão do navegador.

**Áudio permitido / bloqueado / indisponível:**
- **Permitido:** abrir normalmente em navegador com áudio liberado; ouvir impacto no corte e trilha após revelar; usar “Silenciar/Ativar som”.
- **Bloqueado:** abrir com política de autoplay bloqueada (ou forçar suspensão). A UI deve mostrar “Som bloqueado pelo navegador” e o botão “Ativar som”. Clicar em “Ativar som” tenta retomar; se continuar bloqueado/suspenso, mostra “Som indisponível”.
- **Indisponível:** navegador sem `AudioContext` (ou falha no construtor) — UI mostra “Som indisponível...” imediatamente; a animação segue.

**Retorno após link externo (mesma aba):**
1. Com o catálogo carregado, role até Projetos e foque um cartão.
2. Ative “Abrir no GitHub” (mesma aba).
3. Use “Voltar” do navegador: a aplicação restaura fragmento/posição e foco no cartão, sem repetir a entrada.

## Operação, cache e segurança (resumo prático)

- **Atualização do catálogo (GitHub):** não há webhook/polling em segundo plano. O backend atualiza por consulta: na primeira requisição a `/api/v1/catalogo` após o cache expirar (`CACHE_TTL_SECONDS`, padrão 15 min), ele consulta a API do GitHub; se a coleta completar com sucesso, a resposta nova passa a ser servida.
- **Recarregar a aba:** o frontend recarrega o catálogo ao abrir/retentar; a resposta HTTP do catálogo vem com `Cache-Control: no-store`. Recarregar a aba gera nova leitura da API local; o backend pode devolver o cache ainda válido sem consultar o GitHub.
- **Reinício do processo/contêiner:** o cache é em memória — reiniciar perde o cache e a próxima consulta buscará o GitHub novamente. Com múltiplos workers/réplicas, cada um teria cache próprio (o deploy recomendado é 1 worker).
- **Atualizar o código do site:** exige novo deploy (novo build/artefato ou processo reiniciado com o código novo). Push no Git não altera o site publicado sem o fluxo de publicação da hospedagem.
- **Falha na origem com cache anterior:** o backend mantém a última resposta íntegra e devolve `200` com `cache.estado="desatualizado"` e `aviso` (sem perder os projetos). Uma espera curta (`FAILURE_RETRY_SECONDS`) evita martelar o GitHub durante falhas.
- **Falha na origem sem cache:** devolve `503` (ou `429` quando o limite do GitHub/rate limit é informado), com mensagem resumida e `Retry-After`/`tentar_em` quando aplicável.
- **Limites da coleta:** timeout por chamada, orçamento total da coleta, limite de páginas e limite de bytes por resposta. Paginação repetida/URL fora da origem confiável é recusada. Isso evita coleta parcial silenciosa e reduz custo em falhas.
- **Token do GitHub:** opcional, usado só no backend, enviado apenas para `https://api.github.com` (HTTPS, porta 443). Nunca vai ao navegador, ao simulador local, a downloads de README ou a redirecionamentos não confiáveis.
- **Documentação da API:** `/docs`, `/redoc` e `/openapi.json` podem ser desligados com `EXPOSE_DOCS=false` em produção pública (o catálogo continua público em `/api/v1/catalogo`).
- **Simulador:** controles de QA (`PUT /cenario`, `GET /__calls__`) existem apenas em `tests/github_stub.py`; não fazem parte da imagem/rotas da aplicação publicada.
- **Controles que cabem à hospedagem/borda (confirmar remotamente):** HTTPS público, rate limit/concorrência na borda para `/api/v1/catalogo`, WAF/regras de abuso, retenção/acesso a logs, segredos/rotação do `GITHUB_TOKEN`, política de deploy/rollback, proteção de branch e eventuais webhooks do repositório. Esses pontos não são comprováveis só pela cópia local.
- **Arquitetura (por que não tem login/banco/RLS/middleware de auth):** o catálogo é público e somente leitura, sem contas de visitante, sem escrita por usuário e sem dados privados por pessoa. A fonte de verdade é o GitHub + conteúdo editorial estático; por isso não há sessão/login, banco, RLS nem middleware de autenticação. Middleware extra só se resolver risco concreto (ex.: limite de borda na hospedagem); não foi introduzido webhook nem reorganização de classes.

### QA reproduzível (simulador + token fictício)

```bash
# Terminal 1: simulador
python3 -m tests.github_stub --host 127.0.0.1 --port 8011

# Terminal 2 (recuperação/falha): backend com paginação normal e token FICTÍCIO
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 FAILURE_RETRY_SECONDS=5 \
GITHUB_MAX_PAGES=50 GITHUB_COLLECT_TIMEOUT_SECONDS=20 GITHUB_MAX_RESPONSE_BYTES=2000000 \
GITHUB_TOKEN=ghp_TESTE_FALSO_123 python3 -m uvicorn CORE.main:app --host 127.0.0.1 --port 8000
```

1. **Token nunca vai ao simulador (nem ao front):** com o cenário `amostra`, carregue `http://127.0.0.1:8000/` e confirme no DevTools/Network que o navegador chama só `/api/v1/catalogo` (sem `Authorization`). No stub, `GET /__calls__` mostra apenas caminhos/métodos; o token fictício não aparece no HTML/JS/JSON servidos.
2. **Falha e recuperação (cache vazio):** `curl -sS -X PUT --data 'indisponivel' http://127.0.0.1:8011/cenario`; `curl -i http://127.0.0.1:8000/api/v1/catalogo` → `503` com erro resumido e `Retry-After`/`tentar_em`. Anote a contagem de chamadas: `curl -sS http://127.0.0.1:8011/__calls__ | python3 -c "import sys,json; d=json.load(sys.stdin); print(sum(1 for c in d['calls'] if c['path'].startswith('/users/88pedr/repos')))"`. Repita o `GET /api/v1/catalogo` antes de `sleep 6`: a contagem de `/users/88pedr/repos` deve permanecer estável (backoff). Depois `sleep 6`; `curl -sS -X PUT --data 'amostra' http://127.0.0.1:8011/cenario`; `curl -sS http://127.0.0.1:8000/api/v1/catalogo | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['cache']['estado'], d['total'])"` → `atual 10`.
3. **Falha e recuperação (cache anterior):** com `amostra`, faça um `200` inicial; troque para `indisponivel`, aguarde `sleep 3` (TTL) e consulte → `200` com `cache.estado="desatualizado"`, `aviso` e os 10 projetos preservados. Volte `amostra` após a espera e confirme recuperação para `atual`.
4. **Limite da coleta (paginação) — teste separado:** reinicie o backend com `GITHUB_MAX_PAGES=1` (mantendo as demais variáveis). Com cenário `amostra` (2 páginas), a coleta falha sem publicar catálogo parcial: cache vazio → `503`; com cache anterior semeado antes da troca do limite → `200` desatualizado com aviso. Reinicie com `GITHUB_MAX_PAGES=50` para voltar ao normal.
5. **Links:** no cenário `amostra` (`owner=88pedr`), os 10 links “Abrir no GitHub” apontam para `https://github.com/88pedr/<repo>`. Para validar dono configurável, reinicie com `GITHUB_USERNAME=usuario-ficticio` e um simulador/resposta que retorne projetos desse dono: links `https://github.com/usuario-ficticio/<repo>` ficam clicáveis. Um destino de outra origem (ex.: `https://evil.example/...` ou owner diferente) perde apenas o link ("Link indisponível") e o cartão (nome/resumo/linguagens) continua legível.
6. **Foco/acessibilidade:** com throttling de rede, Tab/Shift+Tab durante a cobertura não deve alcançar controles do portfólio (portfólio `inert`). Após revelação, Tab alcança o botão de som. Simule falha de áudio (bloqueio/indisponibilidade) e confirme que a mensagem aparece no `#audio-status` persistente (role=status, fora da entrada). Abra um projeto, use Voltar e confirme foco/rolagem restaurados no cartão.

## API (v1)

- `GET /` — entrega a página HTML (200).
- `GET /404` — entrega a página de erro 404 (status 404).
- `GET /api/v1/catalogo` — retorna JSON com `projetos` e `linguagens` na mesma resposta (mesma versão dos dados).
- `POST /api/v1/catalogo` — 405.
- Rotas desconhecidas — 404 (página HTML para rotas de página; JSON para rotas `/api/*`).
- Respostas da API com `Cache-Control: no-store`.

Em falha sem cache anterior: `503` (GitHub indisponível) ou `429` (limite), com corpo `{"erro": {...}}`.
Em falha com cache anterior: `200` com `cache.estado="desatualizado"`, dados preservados e `aviso` preenchido.
Sucesso sem projetos: `200` com listas vazias.

## Escolhas técnicas (justificativa)

- **FastAPI + Uvicorn:** rotas tipadas/validação e execução simples em localhost.
- **Separação de responsabilidades:** `config.py` (config/env), `github_client.py` (cliente HTTP/normalização de erros), `catalog_service.py` (montagem do catálogo, estatísticas, cache e regras de degradação), `main.py` (rotas/HTTP).
- **Cliente GitHub com `urllib` (stdlib):** sem dependência HTTP extra; timeout e injeção de cliente/relógio para testes.
- **Cache em memória com lock:** TTL configurável (padrão 900s), uma atualização por vez, reaproveitamento do último conjunto íntegro em falhas e bloqueio por limite conhecido.
- **Frontend sem build:** HTML/CSS/JS locais, sem CDN.
- **Canvas 2D para a entrada:** avatar pixelado original + corte diagonal + duas metades em um único canvas com `requestAnimationFrame` (sincronização do impacto no frame do corte).
- **Web Audio API:** impacto e trilha chiptune original sintetizados localmente, ganho mestre para silenciar/reativar, com estados explícitos (bloqueado/indisponível/ativo).
- **Acessibilidade/teclado:** botões/links nativos, foco visível, `aria-live` para status, fragmentos focam título da seção, controle de som sempre operável.
- **Histórico de navegação:** preserva fragmento/scroll/foco no `history.state` + `sessionStorage` e restaura no retorno/bfcache sem repetir a entrada.
- **Responsividade 320px:** layout fluido, navegação com quebra de linha, cards em coluna única e quebra de palavras longas (`overflow-wrap: anywhere`).
- **Observabilidade para QA:** `window.__portfolio` expõe eventos visuais/sonoros/ciclo de vida e estado de áudio.

## Estrutura

```text
backend/        API FastAPI e lógica de catálogo/cache
static/         Frontend (HTML, CSS, JS, fonte local)
tests/          Simulador local da API do GitHub
pesquisa/       Inventário e dados de referência
arquitetura/    Especificação
```
