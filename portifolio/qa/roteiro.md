# Roteiro integrado de QA

## Pre-requisitos

Na raiz do projeto:

```bash
python3 pesquisa/conferir.py
python3 -m tests.github_stub --host 127.0.0.1 --port 8011
```

Em outro processo, com o backend implementado:

```bash
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 \
  python3 -m uvicorn CORE.main:app --host 127.0.0.1 --port 8000
```

As evidencias devem registrar instantes em UTC local, status HTTP, corpo JSON, numero de chamadas ao simulador e, onde aplicavel, frames visuais e ganhos de audio.

## Referencias verificaveis

- Amostra historica: `pesquisa/inventario.json`
- Metadados QA: `qa/dados_referencia.json`
- Esperado: 10 projetos, 214522 bytes entre repositorios originais, C com 69771 bytes e 32.52%, HTML em 3 projetos, Python em 2 projetos e 24134 bytes.
- `automation_for_windows`: `languages: {}` e “Nenhuma linguagem detectada”.
- `Project-RPG_website`: `description: null`, resumo “Projeto de site de RPG”, origem README e link para o README.

## Matriz de casos

| ID | Condicao inicial | Acao | Resultado esperado |
|---|---|---|---|
| A01 | Pagina inicial nova | Aguardar; entrar por clique em uma sessao, Enter em outra e Espaco em outra | Silencio antes do gesto. Dois impactos acompanham fissura em 0 ms e dispersao em cerca de 240 ms, tolerancia 80 ms. Em cerca de 800 ms o titulo recebe foco e uma trilha com uma unica instancia comeca, exceto audio bloqueado. |
| A02 | Tela de entrada, trilha ativa | Silenciar antes de entrar; entrar; Ativar som; Silenciar | Controle sempre visivel e teclado. Silenciar zera ganho de trilha e efeitos; ativar usa uma trilha. Estado muda no texto e nome acessivel. |
| A03 | Reduced motion ou audio bloqueado | Entrar em testes separados | Reduced motion abre diretamente sem efeitos ou impactos. Audio bloqueado nao impede navegacao e permite tentar novamente. |
| A04 | Portfolio aberto | Tab, Shift+Tab, Enter em Projetos, alternar rankings e abrir projeto | Foco visivel; destino/foco de secao atingido; links do repositorio iguais ao href da API; URL externa abre em nova guia ou permite retorno; nomes em portugues. |
| A05 | Largura 320 px e desktop | Percorrer as nove secoes e contatos | Sem rolagem horizontal; nomes quebram; projetos em coluna unica; todos os dados de perfil e contatos continuam legiveis e acionaveis. |
| A06 | Cache frio, amostra | PUT amostra; GET catalogo; abrir Projetos | 200, 10 projetos unicos, dois parametros de exemplo corretos, zero forks e leitura das duas paginas. Mapas vazios mostram “Nenhuma linguagem detectada”. |
| A07 | Amostra carregada | Alternar Bytes e Numero de projetos | Bytes = 214522; C lidera 69771, 32.52%; HTML lidera presença com 3; Python = 24134 em 2 projetos. |
| A08 | Cache frio, fork | PUT fork; reiniciar backend; GET catalogo | 11 projetos, copia fork=true, bytes e rankings identicos a A07. Interface identifica fork. |
| A09 | Amostra cacheada, TTL 2 s | Colocar vazio; GET antes de 2 s e depois de 2.1 s | Antes 200 com 10 itens e datas/contador externos intactos. Depois 200 com listas vazias, zero bytes, novas datas e mensagens de vazio. |
| A10 | Cache frio, vazio | Consultar duas vezes em menos de 2 s | 200 vazio nas duas vezes, um ciclo de coleta e sem divisao por zero ou aviso. |
| A11 | Cache frio | Configurar indisponivel e depois limite; reiniciar backend; consultar | 503 github_indisponivel sem cache ou 429 limite_github com Retry-After quando conhecido. Perfil permanece acessivel e sem cards historicos. |
| A12 | Amostra expirada | Alternar entre indisponivel, parcial e limite; repetir GET | 200 desatualizado com 10 itens, datas antigas e ranking intacto. Aviso diferencia falha; bloqueio conhecido nao toca o provedor. |
| A13 | Falha visivel | Restaurar amostra e usar Tentar novamente apos prazo | 200 atual, aviso null, data renovada e cards visiveis. |
| A14 | Amostra expirada | Disparar dois GET simultaneos | Um ciclo de atualizacao; ambos recebem o mesmo conjunto completo. |
| A15 | Variantes README ausente ou sem explicacao | Configurar `readme_ausente` e `readme_lacuna` no stub | Origem lacuna, fonte null, resumo “Finalidade nao documentada”. Falha transitoria no detalhe preserva cache anterior. |
| A16 | Backend e stub ativos | Entrar, navegar e carregar dados | Todos os recursos da pagina, API e audio usam loopback. Hrefs externos sao HTTPS e nao sao navegados pelo stub. |
| A17 | Backend ativo | POST /api/v1/catalogo e GET rota inexistente | POST 405; rota inexistente 404. |

## Comandos dos cenarios

```bash
# Cenario amostra com pagination
curl -sS -X PUT --data 'amostra' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Cache vazio: mudar somente entre chamadas
curl -sS -X PUT --data 'vazio' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo
sleep 2.1
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Falha com cache frio: reinicie o backend antes
curl -sS -X PUT --data 'indisponivel' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Limite com cache frio: reinicie o backend antes
curl -sS -X PUT --data 'limite' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Fork
curl -sS -X PUT --data 'fork' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Falha na segunda pagina
curl -sS -X PUT --data 'parcial' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# README ausente ou sem evidência de finalidade (cache deve expirar entre cenários)
curl -sS -X PUT --data 'readme_ausente' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo
sleep 2.1
curl -sS -X PUT --data 'readme_lacuna' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo

# Recuperacao
curl -sS -X PUT --data 'amostra' http://127.0.0.1:8011/cenario
curl -i http://127.0.0.1:8000/api/v1/catalogo
curl -sS http://127.0.0.1:8011/__calls__

# Metodos e rota
curl -i -X POST http://127.0.0.1:8000/api/v1/catalogo
curl -i http://127.0.0.1:8000/rota-inexistente
```

## Evidencia minima

Guardar no log da execucao: servidor iniciado em localhost; PUT do cenário; status e corpo de cada GET; chamadas do stub; datas consultado_em/expira_em; largura de 320 px; resultado de teclado; instantes de audio visual e ganho; POST/404; e links externos observados.

## Timeout real na segunda página

Na raiz do projeto, com Google Chrome disponível como `google-chrome` e um ambiente virtual Python ativo, execute:

```bash
python -m pip install -r requirements.txt websockets
python qa/validar_timeout.py > qa/evidencias-timeout.json
python -m json.tool --no-ensure-ascii qa/evidencias-timeout.json
```

O teste inicia e encerra seu próprio Chrome e processos em loopback. Precisa das portas livres 18211 (origem), 18201 e 18202 (backends independentes) e 18222 (Chrome). Se Chrome/CDP e backend utilizarem ambientes Python diferentes, execute o script com o Python que tem websockets e defina BACKEND_PYTHON para o executável do ambiente com FastAPI.

O cenário `lento` atrasa a segunda página em 2 s. Com GITHUB_TIMEOUT_SECONDS=1.1, GITHUB_COLLECT_TIMEOUT_SECONDS=10, CACHE_TTL_SECONDS=3 e FAILURE_RETRY_SECONDS=4, a página 1 termina e a página 2 excede o limite por chamada. O cliente converte o timeout de transporte em GitHubTimeout, subclasse de GitHubUnavailable. O serviço preserva o contrato público de indisponibilidade. A evidência contém a mensagem visível, cartões, código HTTP do recurso no navegador, chamadas à origem, prazo e logs. A recuperação é acionada pelo botão **Tentar novamente** depois de liberado. O cenário fork distingue a nova coleta pela presença do décimo primeiro cartão.

Para acompanhar manualmente, em terminais separados:

```bash
python -m tests.github_stub --host 127.0.0.1 --port 18211 --atraso-segundos 2
```

```bash
GITHUB_API_BASE=http://127.0.0.1:18211 GITHUB_TIMEOUT_SECONDS=1.1 GITHUB_COLLECT_TIMEOUT_SECONDS=10 CACHE_TTL_SECONDS=3 FAILURE_RETRY_SECONDS=4 python -m uvicorn CORE.main:app --host 127.0.0.1 --port 18201 --no-access-log
```

```bash
curl -fsS -X PUT --data lento http://127.0.0.1:18211/cenario
curl -i http://127.0.0.1:18201/api/v1/catalogo
curl -fsS http://127.0.0.1:18211/__calls__
curl -fsS -X PUT --data fork http://127.0.0.1:18211/cenario
```

Abra http://localhost:18201/ e use a nova tentativa após o prazo. O terminal do Uvicorn mostra as linhas `catalogo pagina=`, `falha=timeout`, `origem_consultada=false` e `coleta=sucesso`. Os registros do catálogo incluem apenas campos selecionados, sem URL, cabeçalhos, token ou corpo. O controle PUT do simulador zera seu contador. Para o cache vencido, use um processo novo, consulte primeiro no cenário amostra, aguarde mais de 3 s e repita a sequência com lento.

**Oito leituras concorrentes no ensaio anterior.** O arquivo de chamadas daquele ensaio registrou 1 GET da página 1 e 1 da página 2, totalizando 2 chamadas de listagem. Somando as 10 consultas de linguagens e 1 de README, foram 13 chamadas de dados à origem. O GET de inspeção do próprio simulador fica fora da contagem.

## Resposta bem-sucedida com cinco segundos de atraso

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
5. **Remover o atraso / restaurar:** pare o proxy (`Ctrl+C` no terminal do proxy) e o backend da porta `8001`; suba o backend novamente na porta `8000` (comando padrão do README). O atraso era de uso único; para repetir o teste, reinicie o proxy e use uma nova sessão do navegador.


Os utilitários de captura visível e de aba oculta aceitam QA_SITE_URL para selecionar a instância local.
