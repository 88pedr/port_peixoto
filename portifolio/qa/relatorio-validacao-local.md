# Relatório de validação local — Portfólio RPG

> Registro histórico. Para reproduzir hoje, use [CORE](../CORE/), [APP](../APP/) e o [roteiro atual](roteiro.md). Os comandos e caminhos abaixo pertencem à versão ensaiada.

**Executado em:** validação base em 8 de dezembro de 2026, aproximadamente 21h52–21h55; revalidação da etapa 3 iniciada após 22h19 (Bahia, UTC−03).  
**URL:** `http://localhost:8000/`  
**Navegador:** Chrome 158.0.8127.36 headless, perfil isolado, viewport 1280 × 900, instrumentado por CDP. A sessão do Maestro não respondeu ao controle de viewport; a aba de teste foi fechada ao final.  
**Ambiente:** aplicação e simuladores vinculados somente a `127.0.0.1`; TTL de 2 segundos. Viewports anteriores: 320 px e 1440 px. O Chrome headless não forneceu saída física ou captura de áudio.

## Comandos e método

`python3 pesquisa/conferir.py` terminou com `OK`. A aplicação e o simulador já estavam ativos em `localhost:8000` e `127.0.0.1:8011`; o backend da aplicação usou o ambiente já instalado em `/tmp/testvenv` porque o `python3` global não tem FastAPI nem pip. Para isolar cache frio, foram iniciados backends novos nas portas 8003, 8005 e 8006. Os casos de README foram exercitados com o simulador atualizado na porta 8012 e backend na 8004.

Comandos de controle e consulta usados:

```bash
# Comandos de execução indicados pelo README (serviços 8000/8011 já estavam ativos)
python3 -m tests.github_stub --host 127.0.0.1 --port 8011
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 \
  /tmp/testvenv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Backend novo para reproduzir falhas sem cache anterior
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 \
  /tmp/testvenv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8003

# Stub/backend adicionais usados para as variantes A15
python3 -m tests.github_stub --host 127.0.0.1 --port 8012
GITHUB_API_BASE=http://127.0.0.1:8012 CACHE_TTL_SECONDS=2 \
  /tmp/testvenv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8004

# Amostra, cache, paginação e log do simulador
curl -sS -X PUT --data 'amostra' http://127.0.0.1:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo
curl -sS http://127.0.0.1:8011/__calls__

# Reproduzir expiração com CACHE_TTL_SECONDS=2
curl -sS -X PUT --data 'vazio' http://127.0.0.1:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo
sleep 2.1
curl -i http://localhost:8000/api/v1/catalogo

# Cache frio: primeiro escolha o cenário, depois consulte o backend recém-iniciado
curl -sS -X PUT --data 'indisponivel' http://127.0.0.1:8011/cenario
curl -i http://localhost:8003/api/v1/catalogo
curl -sS -X PUT --data 'limite' http://127.0.0.1:8011/cenario
curl -i http://localhost:8003/api/v1/catalogo

# Falha na segunda página e fork
curl -sS -X PUT --data 'parcial' http://127.0.0.1:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo
curl -sS -X PUT --data 'fork' http://127.0.0.1:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo

# README ausente e sem explicação, com backend 8004 apontado ao stub 8012
curl -sS -X PUT --data 'readme_ausente' http://127.0.0.1:8012/cenario
curl -i http://localhost:8004/api/v1/catalogo
sleep 2.1
curl -sS -X PUT --data 'readme_lacuna' http://127.0.0.1:8012/cenario
curl -i http://localhost:8004/api/v1/catalogo

# Contrato HTTP
curl -i -X POST http://localhost:8000/api/v1/catalogo
curl -i http://localhost:8000/rota-inexistente

# Abrir a aplicação no navegador do Maestro
node maestro-cli open-browser http://localhost:8000 \
  --agent <agent-id>
```

Na validação base, o Chrome recebeu métricas de viewport de 320 × 1000 e 1440 × 1000 pelo CDP. Para áudio, a verificação foi programática (`window.__portfolio`, estado do `AudioContext`, ganho mestre e identificador da trilha); este ambiente não ofereceu captura de loopback para confirmar o som fisicamente. Naquela execução os links externos foram inspecionados por `href`; a navegação interceptada solicitada está registrada abaixo.

### Revalidação solicitada da etapa 3

Serviços conferidos antes dos ensaios: `GET /` e `GET /api/v1/catalogo` em `localhost:8000` retornaram 200; o simulador permaneceu em `127.0.0.1:8011`.

```bash
curl -sS -o /tmp/qa-home.html -w 'GET / status=%{http_code} time=%{time_total}\n' http://localhost:8000/
curl -sS -o /tmp/qa-catalog.json -w 'GET catalog status=%{http_code} time=%{time_total}\n' http://localhost:8000/api/v1/catalogo
ss -ltnp | grep -E ':(8000|8011)\b'
```

Chrome isolado foi iniciado com:

```bash
google-chrome --headless=new --no-sandbox --disable-gpu \
  --remote-debugging-port=9222 --remote-allow-origins='*' \
  --user-data-dir='<raiz-do-projeto>/.qa-copilot-profile-20261208' \
  about:blank
```

O perfil temporário foi removido e a porta 9222 fechada depois dos ensaios. O atraso foi aplicado apenas à requisição do navegador, por CDP `Fetch.enable`/`Fetch.requestPaused` para `GET http://localhost:8000/api/v1/catalogo`; o teste segurou a requisição por 5000 ms e então chamou `Fetch.continueRequest`. Às 4,5 s, a página ainda mostrava “Carregando portfólio...”, havia zero cartões e `entryStarted=false`; o ciclo medido até liberar a resposta foi **5000,495 ms**. Depois do HTTP 200, havia dez cartões e uma ocorrência de cada `catalogo-pronto`, `entrada-iniciada`, `impacto-corte`, `revelacao` e `entrada-concluida`, sem clique nem tecla. O evento visual foi registrado em `elapsedMs=307,8`; o evento de áudio no mesmo instante foi `kind=ignorado`, pois o `AudioContext` estava suspenso. Isso confirma a espera e a entrada única, não uma saída acústica sincronizada.

Para os demais estados, o CDP devolveu ao navegador respostas controladas de catálogo: 200 vazio e 503 frio simulado. Ambos renderizaram o estado final correspondente antes da entrada única. Com `prefers-reduced-motion: reduce`, os dez cartões carregaram e a sequência registrou `entrada-reduzida`/`revelacao`, sem corte nem evento de impacto. A imagem [`entrada-impacto-visual.png`](entrada-impacto-visual.png) registra o avatar e a diagonal durante a abertura; é uma captura visual, não uma gravação audiovisual sincronizada.

No ensaio de áudio bloqueado, antes da tentativa o contexto estava `suspended`, o status dizia “Som bloqueado pelo navegador” e o botão “Ativar som”. Com `resume()` forçado a rejeitar, depois da tentativa o status visível passou a “Som indisponível. Tente "Ativar som" novamente.”, o rótulo continuou “Ativar som”, `aria-pressed=true`, o contexto permaneceu suspenso e não havia trilha. Em um ensaio separado, um clique CDP permitido levou o contexto a `running`, iniciou uma instância da trilha e alterou o botão para “Silenciar som”; a contagem do evento de impacto permaneceu em um, sem repeti-lo. Isso valida estados internos e UI, mas não confirma audibilidade.

Para o retorno, o teste focou por teclado o link real de `automation_for_windows`, com fragmento `#projetos` e `scrollY=1100`; o destino GitHub foi interceptado e respondido com HTML de teste local, sem tráfego externo. Após Voltar, o mesmo documento retornou por `pageshow-bfcache`, com fragmento `#projetos`, rolagem 1100 (Δ **0 px**), foco no mesmo link, dez cartões e mesmo `entryRunId`; a contagem visual permaneceu três (Δ **0**, sem nova entrada).

## Resultados dos 17 critérios

| ID | Resultado esperado | Observação efetiva e evidência | Status |
|---|---|---|---|
| A01 | Entrada automática única após catálogo e visuais prontos; diagonal e áudio dentro de 80 ms em gravação audiovisual. | Catálogo lento: espera medida em 5000,495 ms; zero cartões e entrada não iniciada aos 4,5 s. Após HTTP 200: dez cartões antes da entrada e um corte/revelação. Primeiro quadro completo: `performance.now=5395,3 ms` (`elapsedMs=307,8`); início audível: **não medido** (`kind=ignorado`, `AudioContext=suspended`); desvio absoluto: **não calculável** (limite 80 ms). O registro histórico mantém o desvio de 263,1 ms acima do limite; esta execução não o esclarece. | **INCONCLUSIVO** |
| A02 | Identificar saída física e ouvir impacto, trilha, silêncio e retomada sem sobreposição. | Saída física/dispositivo: **não identificado**; escuta e captura sincronizada: **não disponíveis**. Em estado interno, o autoplay começou suspenso; depois de clique, `AudioContext=running`, uma trilha ativa e impacto não repetido. Nenhuma escuta física foi possível. | **INCONCLUSIVO** |
| A03 | Bloqueio/falha mantém Ativar som; UI só indica ativo com contexto running; movimento reduzido revela sem impacto. | Bloqueio deixou animação terminar e mostrou “Ativar som”. `resume()` rejeitado deixou “Som indisponível”, botão “Ativar som”, `aria-pressed=true`, contexto suspenso e sem trilha. Clique posterior permitido iniciou uma trilha apenas quando o contexto ficou `running`, sem repetir impacto. Movimento reduzido registrou só `entrada-reduzida`/`revelacao`, sem corte ou impacto; catálogos vazio e 503 também abriram após o estado final ser renderizado. | **PASSOU** |
| A04 | Abrir projeto na mesma aba, voltar e restaurar seção, rolagem, foco e entrada sem repetição. | Enter abriu o documento de teste servido pela interceptação CDP do link GitHub real, sem tráfego externo. Voltar retornou via bfcache a `#projetos`, `scrollY=1100` (Δ 0 px), foco no link `automation_for_windows`, dez cartões e mesmo `entryRunId`; eventos visuais Δ 0. | **PASSOU** |
| A05 | Conteúdo e contatos íntegros a 320 px, sem rolagem horizontal. | Em 320 px, `innerWidth=320`, `scrollWidth=320`, projetos em uma coluna e nove seções presentes. Conferidos três empregos, três formações, quatro certificações, duas entradas de liderança, sete competências e os cinco destinos de contato fornecidos. Em 1440 px, `scrollWidth=1425`, sem overflow. | **PASSOU** |
| A06 | Catálogo de amostra com dez itens únicos, duas páginas, metadados e resumo do README. | `GET /api/v1/catalogo` retornou 200, dez itens; nomes, URLs, `fork`, descrição e mapas de linguagens coincidiram com os dez registros do inventário. O stub registrou duas páginas, chamadas de linguagens e README. `automation_for_windows` retornou `{}` e o cartão mostrou “Nenhuma linguagem detectada”. O projeto RPG exibiu “Projeto de site de RPG” e link para a fonte README. | **PASSOU** |
| A07 | Rankings por bytes e frequência corretos. | Total original: 214.522 bytes. C: 69.771 bytes, 32,52%, um projeto. HTML: 6.163 bytes, 2,87%, três projetos. Com o controle de frequência, HTML ficou no topo; Python: 24.134 bytes em dois projetos. | **PASSOU** |
| A08 | Fork aparece, mas não altera estatísticas de originais. | Cenário `fork`: API retornou 11 projetos; cartão adicional exibiu o selo “Fork”. Bytes totais permaneceram 214.522 e C permaneceu com 69.771 bytes. | **PASSOU** |
| A09 | Antes do TTL, reutilizar cache; após 2 s, atualizar para vazio e avançar datas. | Após aquecer com amostra, mudar o stub para `vazio` antes da expiração ainda retornou os dez itens, mesma data e zero chamadas ao provedor. Depois de 2,1 s, retornou listas vazias, 200 e nova data; chamada subsequente reutilizou esse cache vazio sem nova chamada. | **PASSOU** |
| A10 | Vazio em cache frio retorna 200 e é cacheável. | Em backend isolado sem catálogo anterior, duas consultas retornaram 200, total zero e listas vazias. A segunda não acrescentou chamadas ao provedor. A interface mostrou “Nenhum repositório público encontrado” e “Sem dados de linguagens”. | **PASSOU** |
| A11 | Falha fria distingue 503/429; sem cartões antigos e com mensagens apropriadas. | Backend frio com `indisponivel`: 503 e `github_indisponivel`; interface mostrou mensagem de falha, perfil continuou disponível e zero cartões históricos. Com `limite`: 429, `limite_github`, `Retry-After` e horário local; botão de nova tentativa ficou desabilitado até o prazo. | **PASSOU** |
| A12 | Com cache anterior, falhas preservam catálogo íntegro e datas; bloqueio não consulta provedor de novo. | `parcial` falhou na segunda página: 200 desatualizado, dez cartões e datas do último sucesso. `indisponivel` também preservou o catálogo. Com `limite`, resposta stale manteve os dez itens, indicou próxima tentativa e desabilitou o botão. Repetir durante o bloqueio não gerou nova consulta externa. | **PASSOU** |
| A13 | Nova tentativa após falha recupera catálogo atual. | Após restaurar `amostra`, “Tentar novamente” recuperou 200 atual e dez cartões tanto depois de 503 frio quanto de catálogo stale por falha parcial. | **PASSOU** |
| A14 | Dois GETs concorrentes compartilham uma atualização. | Após expiração, dois GETs paralelos retornaram 200 e dez itens cada; o stub registrou um único ciclo completo (13 chamadas: duas páginas, dez linguagens e um README). | **PASSOU** |
| A15 | README ausente ou sem explicação produz lacuna sem inventar fonte. | Com cenários `readme_ausente` e `readme_lacuna`, o projeto retornou “Finalidade não documentada”, `origem_resumo=lacuna` e `fonte_resumo=null`. | **PASSOU** |
| A16 | Rede e recursos da página em loopback; links externos podem ser conferidos sem visitar. | CDP registrou apenas `localhost:8000` para HTML, CSS, JS, fonte e API; nenhum recurso externo foi solicitado. Hrefs do GitHub foram conferidos sem navegar para fora. | **PASSOU** |
| A17 | POST do catálogo = 405; rota desconhecida = 404. | `POST /api/v1/catalogo` retornou 405 e `GET /rota-inexistente` retornou 404. | **PASSOU** |

## Bloqueios restantes

- **A01 — sincronização audiovisual não comprovada.** A sequência visual e a espera do catálogo passaram, mas o evento de áudio foi ignorado com `AudioContext=suspended`; nenhum início de transiente foi capturado. Portanto, os tempos do quadro completo e do início audível, o desvio absoluto e o limite de **80 ms** continuam sem medição. O desvio histórico de 263,1 ms também permanece sem esclarecimento. **Inconclusivo; bloqueia a aprovação.**
- **A02 — saída física não verificada.** Não foi possível identificar nem ouvir uma saída física, confirmar silêncio/retomada acusticamente ou registrar uma captura sincronizada. O estado Web Audio em execução é evidência interna, não prova de audibilidade. **Inconclusivo; bloqueia a aprovação.**

## Parecer

**Não aprovado para entrega final.** Totais dos 17 critérios: **15 PASSOU, 0 FALHA, 2 INCONCLUSIVO**. A entrada automática (inclusive sucesso lento, vazio e erro), movimento reduzido, bloqueio/falha de áudio e retorno por Voltar passaram nos ensaios descritos. A01 e A02 continuam obrigatórios e inconclusivos por falta de captura/escuta da saída física; a etapa para antes da entrega.
