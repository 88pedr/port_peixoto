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
  python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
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
