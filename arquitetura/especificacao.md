# Portfólio RPG de Pedro Henrique Peixoto Cardoso

Contrato da etapa 2 para implementação e QA. Raiz do projeto: `/home/pedro_peixoto/Área de trabalho/agentes`. A referência histórica está em `pesquisa/inventario.json` e `pesquisa/inventario.md`, coletados em 08/12/2026 às 21h22 na Bahia. Os valores históricos servem para testes determinísticos. Em modo normal, a interface apresenta o resultado da consulta ao GitHub.

## Execução e componentes

Um processo Python em 127.0.0.1:8000 serve a página em http://localhost:8000/ e a API na mesma origem. Usar FastAPI para rotas tipadas e validação de respostas, Uvicorn para execução, cliente HTTP com timeout para GitHub. Separar roteamento, cliente GitHub, montagem do catálogo e cache. O cliente e o relógio devem ser substituíveis nos testes. Documentar instalação e execução no README e valores de configuração em .env.example. Token GitHub opcional e utilizado apenas pelo backend.

Usar HTML semântico, CSS e módulos JavaScript locais. Âncoras e botões nativos atendem navegação e teclado sem ferramenta de build. CSS cria molduras, contraste e tipografia retrô com fontes locais. Canvas 2D anima o avatar e a máscara de duas metades com requestAnimationFrame. Web Audio API sintetiza impactos e uma sequência melódica original em ondas quadradas/triangulares, com ganho mestre para silenciar tudo. Ilustração, efeitos e música são originais. Todos os recursos carregados pelo navegador vêm de localhost.

## Percurso e conteúdo

A tela inicial mostra o nome e o estado de carregamento. A abertura é automática. Depois da transição, o foco vai ao título do portfólio. A navegação tem links para Resumo, Projetos, Linguagens, Experiências, Formação, Certificações, Liderança, Competências e Contatos. Cada link atualiza o fragmento e leva ao título da seção. Projetos lista nome, resumo, linguagens e indicação de fork quando aplicável. “Abrir no GitHub” é um link para html_url com indicação de destino externo. Abrir na mesma aba permite voltar pelo navegador. Linguagens oferece dois controles identificados por “Bytes” e “Número de projetos”, com valores numéricos legíveis independentemente da cor.

Tab e Shift+Tab percorrem os controles na ordem de leitura, com foco visível. Enter ativa links. Enter e Espaço ativam botões focados. Em 320 px de largura, a navegação quebra linhas, projetos ficam em coluna única e nomes longos quebram dentro dos cartões. Após a abertura, o perfil continua acessível durante falha e nova tentativa do catálogo.

### Conteúdo fornecido por Pedro

* **Nome:** Pedro Henrique Peixoto Cardoso
* **Título:** Estudante de Sistemas de Informação (IFBA) \| Estagiário de TI \| AWS Student Builder Group Leader
* **Localização:** Feira de Santana, Bahia, Brasil
* **Contato:** e-mail, WhatsApp, telefone, LinkedIn e GitHub com destinos em [`static/links.json`](../static/links.json).
* **Resumo Profissional:** Estudante de Bacharelado em Sistemas de Informação no IFBA (Campus Feira de Santana) e estagiário de TI na Allure Informática, atuando com diagnóstico e solução de problemas de hardware e software, montagem de computadores, instalação/formatação de sistemas operacionais e atendimento direto ao cliente. Focado em lógica de programação, scripts e automação via APIs para otimizar processos manuais. Líder estudantil do AWS Student Builder Groups, organizando eventos e workshops de cloud computing. Busco estágio em desenvolvimento de software.
* **Experiência Profissional:**
  1. **Allure Informática** — Estagiário de TI (Jun/2026 – Atual \| Feira de Santana, BA): Diagnóstico e reparo de hardware/software, montagem sob medida, manutenção preventiva/corretiva, formatação/instalação de SOs e consultoria técnica ao cliente.
  2. **RDS Serviços LTDA** — Assistente de Caixa e Suporte Interno (Jan/2026 – Abr/2026 \| Valença, BA): Atendimento, vendas, gestão de fluxo de caixa/fechamento mensal em Excel, configuração de balanças, formatação e manutenção básica.
  3. **Secretaria de Agricultura e Meio Ambiente** — Estagiário (Jan/2025 – Mar/2025 \| Jiquiriçá, BA): Organização de agendas/compromissos e apoio em atividades de campo.
* **Formação Acadêmica:**
  * Bacharelado em Sistemas de Informação — IFBA (Abr/2026 – Abr/2030)
  * Ensino Médio Técnico em Agropecuária — IF Baiano (Mar/2023 – Mar/2026)
  * Curso de Inglês — Cursos Vilaronga Idiomas (Ago/2026 – Ago/2030)
* **Certificações & Liderança:**
  * AWS Technical Essentials
  * AWS SBG Leader Badge (AWS Student Builder Group Leader)
  * Esquenta DevOpsDays - IFBA 2026
  * Comissão Organizadora e Participação — I Conexão Científica IFBA Campus Feira de Santana
* **Principais Competências:** Perspicácia técnica, Liderança, Engajamento estudantil, Hardware/Sistemas Operacionais, Lógica de programação, Scripts e Automação via APIs, Cloud Computing (AWS).

Separar o papel de líder AWS e a organização de eventos na seção Liderança. Os contatos devem ser links acionáveis de e-mail, WhatsApp, telefone, LinkedIn e GitHub.

## Diagnóstico da primeira validação

O QA executou o fluxo anterior em Chrome 158 por CDP, com a aba ativa em localhost. Estes passos descrevem a versão testada em 8 de dezembro. Os critérios revisados abaixo são o contrato para a próxima execução. [Relatório de QA](../qa/relatorio-validacao-local.md)

| Item | Como o QA reproduziu e o que encontrou | Evidência exigida na revalidação |
|---|---|---|
| A01 · sincronização | Em sessão nova, acionar Entrar e comparar os tempos de performance.now() de window.__portfolio.visualEvents e audioEvents. Dispersão em 1541,5 ms e chamada de impacto em 1804,6 ms: **263,1 ms**, excedendo o limite de **80 ms** em **183,1 ms**. Cinco repetições posteriores deram 0,3–2,5 ms. | Medir o primeiro quadro com o corte completo e o início efetivo do transiente na mesma gravação audiovisual. Anexar valores individuais, inclusive a primeira execução a frio. |
| A02 · saída física | Abrir com som, silenciar, reativar e silenciar. Ganho 1/0 e identificador único da trilha acompanharam o botão. O ambiente não capturou a saída. | Registrar dispositivo de saída e verificação auditiva local de impacto, música, silêncio e retomada. Anexar captura de saída sincronizada para medir A01. Se só houver evidência interna ou loopback digital, identificar exatamente o que foi verificado e manter a escuta física pendente. |
| A03 · áudio negado | Suspender o contexto, fazer resume() rejeitar, entrar silenciado e tentar ativar. O botão passou a “Silenciar som” e ganho 1, embora o contexto continuasse suspenso e a trilha parada. | Capturar o estado visível, o texto acessível, o estado real do contexto e a trilha antes/depois da tentativa, tanto para rejeição quanto para recuperação. |
| A04 · retorno | Navegar por teclado, focar títulos e comparar href de cada projeto com a API. O QA encerrou antes de clicar e voltar. | Registrar ida real a outro documento na mesma aba e Voltar, com fragmento, posição, foco e contagem de entradas antes/depois. Usar o destino interceptado descrito abaixo. |

No fluxo anterior em static/app.js, o marcador visual era emitido antes de animateDispersion() e o sonoro após a preparação do oscilador. playImpact também registrava tentativa sem contexto. O relatório não isola a causa do atraso de 263,1 ms. Preparar sprite, máscaras e buffers antes de iniciar e usar uma linha de tempo comum para quadro e som. Separar tentativa, áudio agendado e saída medida nos registros de QA.

## Referências e coreografia original

A arte oficial diante da fonte mostra que a silhueta distingue os personagens mesmo sobre um fundo luminoso. A animação de ataque de Kris catalogada pela wiki tem oito quadros e reúne poses de preparação e ataque. Usar esses dois detalhes para tornar legível a passagem de repouso a extensão num avatar pequeno. O desenho, o gesto diagonal e a abertura do portfólio serão originais. [Arte oficial de Deltarune](https://deltarune.com/) · [Animação de ataque de Kris](https://deltarune.wiki/w/File:Kris_battle_attack.gif)

A inspeção dos arquivos do projeto, do desenho em static/app.js e da pasta de imagens do grupo não encontrou sprite pessoal de Pedro. Criar um avatar original identificado como Pedro, com um crachá de TI em pixels. O crachá é uma escolha visual baseada no perfil profissional. Usar formas locais ou uma folha de sprites local.

| Pose | Tempo de referência após a prontidão | Imagem e som |
|---|---|---|
| 1 · Repouso | 0–150 ms | Pedro aparece no centro, de perfil, sobre o painel opaco. |
| 2 · Antecipação | 150–300 ms | Flexiona os joelhos e recua o braço. O painel permanece inteiro. |
| 3 · Impacto | Primeiro quadro a partir de 300 ms | Estende o braço uma vez. Um único traço claro e contínuo cruza o painel da região superior esquerda à inferior direita. Este primeiro quadro com a diagonal completa é a referência visual do único impacto. |
| 4 · Revelação | Até aproximadamente 850 ms | A metade superior direita desliza para cima e para a direita. A inferior esquerda desce para a esquerda. O vão cresce sobre o portfólio já composto até as metades saírem da área visível. Pedro conclui a pose sem outro golpe. |

## Carregamento, som e retorno

- **Antes do primeiro quadro**, iniciar o GET do catálogo e preparar a composição atrás da cobertura. Aguardar CSS aplicado, fontes necessárias resolvidas, sprite decodificado ou desenho procedural pronto, máscaras dimensionadas e catálogo renderizado no DOM: cartões e rankings, vazio ou erro com nova tentativa. Uma falha de rede ou timeout deve concluir a consulta com erro visível. Se um recurso visual falhar, preparar a alternativa local antes de abrir. Mostrar “BEM VINDO AO MEU DOMINIO” durante a espera e manter o aviso de carregamento acessível a leitores de tela. O áudio nunca integra essa condição de prontidão.
- **Disparo único.** Após o DOM montado e uma oportunidade de pintura, iniciar automaticamente em aba visível. Instrumentar recursos prontos, catálogo renderizado, primeiro quadro, impacto e fim em relógio monotônico. Atribuir um identificador à execução. Bloquear reentrada durante animação, resize, recuperação do catálogo e pageshow. Guardar a conclusão para a sessão da aba, inclusive recarga e retorno pelo histórico. Em nova sessão independente, a entrada volta a estar disponível.
- **Áudio permitido.** Confirmar contexto running e saída habilitada. Agendar um único impacto para a pose 3 e iniciar uma instância da trilha original em loop ao revelar o conteúdo. “Silenciar” e “Ativar som” controlam o ganho e refletem o estado confirmado. Silenciar durante a carga também vale para o impacto. Uma ativação posterior inicia ou retoma só a trilha depois da revelação, sem reproduzir o corte passado.
- **Bloqueado.** Contexto suspenso ou autorização pendente não retém o primeiro quadro. Exibir “Som bloqueado pelo navegador” e botão “Ativar som”. Dentro do gesto, tentar criar/retomar, verificar running e só então indicar som ativo. Se rejeitado ou continuar suspenso, mostrar “Som indisponível” em região de status visível e anunciada e manter “Ativar som” para nova tentativa. Se a API estiver ausente, ou o construtor falhar, indicar indisponibilidade de imediato. Sem API, explicar que o áudio não está disponível neste navegador. Não anunciar a trilha como ativa.
- **Acessibilidade.** Controle de som visível e operável por Tab, Enter e Espaço. Na primeira abertura, focar o título principal, salvo se o visitante já estiver operando o controle de som. Em movimento reduzido, aguardar os mesmos dados e recursos e revelar diretamente, sem deslocamento nem impacto. Respeitar a preferência de som para a trilha.
- **Histórico.** Manter os links reais de projeto na mesma aba. Antes de sair, preservar na entrada do histórico o fragmento, a posição vertical e a identidade do link focado. Ao voltar, restaurar depois de reconstruir o catálogo, com foco sem deslocar a tela. Restaurar também com a página preservada no cache de navegação do navegador (bfcache). Evitar refocar o título ou disparar a música em duplicata.

## API v1

GET / entrega HTML (200). GET /api/v1/catalogo entrega JSON com projetos e estatísticas na mesma versão dos dados, evitando duas atualizações para a mesma tela. O perfil é conteúdo local servido com o HTML. Rotas desconhecidas retornam 404 e método POST na rota do catálogo retorna 405. O navegador deve reconsultar o servidor a cada acesso à API (Cache-Control: no-store).

Todos os campos documentados são obrigatórios. Apenas os marcados com “ou null” aceitam null. Inteiros de contagem e bytes são não negativos. URLs são strings HTTPS. Instantes são strings ISO 8601 com fuso.

| Campo no corpo 200 | Tipo e significado |
|---|---|
| projetos | Lista de Projeto, ordenada por name sem distinguir maiúsculas |
| total | Inteiro, tamanho de projetos incluindo forks |
| linguagens | Lista de Estatística, ordenada por bytes decrescentes e depois por nome crescente |
| total_bytes | Inteiro, soma dos bytes dos originais |
| cache | Objeto com estado (“atual” ou “desatualizado”), consultado_em e expira_em (instantes do último sucesso) |
| aviso | Falha ou null |

Projeto tem name (string), html_url (URL), fork (booleano), description (string original ou null), resumo (string para exibição), origem_resumo (“descricao”, “readme” ou “lacuna”), fonte_resumo (URL do repo, URL do README ou null, respectivamente) e languages (objeto linguagem → inteiro em bytes). Usar descrição preenchida primeiro. Quando faltar, usar título ou trecho inteligível do README em texto simples, com o resumo editorial validado abaixo para o projeto RPG. Se faltar evidência, usar “Finalidade não documentada”, origem lacuna. README ausente (404) permite esse resultado. Falha transitória na coleta deve seguir as regras do cache.

Exemplos de objetos reais em projetos:

```json
[
  {"name":"automation_for_windows","html_url":"https://github.com/88pedr/automation_for_windows","fork":false,"description":"Automação para formatação na bancada","resumo":"Automação para formatação na bancada","origem_resumo":"descricao","fonte_resumo":"https://github.com/88pedr/automation_for_windows","languages":{}},
  {"name":"Project-RPG_website","html_url":"https://github.com/88pedr/Project-RPG_website","fork":false,"description":null,"resumo":"Projeto de site de RPG","origem_resumo":"readme","fonte_resumo":"https://github.com/88pedr/Project-RPG_website/blob/main/README.md","languages":{"Python":579,"HTML":473}}
]
```

Estatística tem nome (string), bytes e projetos (inteiros), percentual (número, arredondado a duas casas, 100 × bytes / total_bytes, zero se denominador zero). Excluir forks de numerador, denominador e contagem por linguagem. Cada projeto original contribui uma presença por linguagem com bytes positivos. Um objeto vazio não acrescenta presenças. Para a visão de frequência, ordenar projetos decrescente e desempatar por nome crescente. Exemplos da amostra: {"nome":"C","bytes":69771,"projetos":1,"percentual":32.52} e {"nome":"HTML","bytes":6163,"projetos":3,"percentual":2.87}.

Exemplo completo de sucesso vazio:

```json
{"projetos":[],"total":0,"linguagens":[],"total_bytes":0,"cache":{"estado":"atual","consultado_em":"2026-12-09T00:22:32Z","expira_em":"2026-12-09T00:37:32Z"},"aviso":null}
```

Falha tem codigo (“github_indisponivel” ou “limite_github”), mensagem (string em português) e tentar_em (instante ou null). Antes do primeiro sucesso, retornar 503 para timeout, erro de rede, resposta inválida ou erro do provedor, e 429 para limite do GitHub (429 ou 403 identificado como limitação). Corpo de exemplo:

```json
{"erro":{"codigo":"limite_github","mensagem":"Limite de consultas do GitHub atingido.","tentar_em":"2026-12-09T01:00:00Z"}}
```

Quando houver prazo do provedor, derivar tentar_em de Retry-After ou X-RateLimit-Reset e respeitá-lo. Em resposta 429, também enviar Retry-After em segundos quando conhecido. Em sucesso degradado, a mesma estrutura Falha fica em aviso.

## Coleta, expiração e interface

O primeiro GET do catálogo consulta /users/88pedr/repos?type=owner&per_page=100 e segue todos os links rel=next. Deduplicar por id. Buscar /languages de cada projeto e o README quando necessário. Publicar o conjunto apenas após completar todas as páginas e detalhes. Cache em memória, compartilhado por todas as abas do processo, com uma atualização simultânea por vez. Um sucesso vazio também é cacheável. Reiniciar o processo limpa o cache.

TTL padrão de 900 segundos desde o sucesso. Antes da expiração, devolver 200 atual sem chamada externa. Com idade ≥ TTL, o próximo GET aguarda a atualização. Sucesso substitui o conjunto e avança as datas. Falha preserva o último conjunto íntegro, inclusive vazio, com 200 desatualizado, datas antigas e aviso. Durante um bloqueio conhecido, responder da mesma forma sem consultar o provedor novamente. Sem cache, aplicar 503/429 conforme acima. A amostra histórica é exclusiva dos testes. Atualizar a página ou usar “Tentar novamente” dispara o mesmo GET. Nenhuma atualização periódica obrigatória.

Enquanto aguarda, mostrar “Carregando projetos”. Sucesso vazio mostra “Nenhum repositório público encontrado” e “Sem dados de linguagens”. Cache desatualizado mantém cartões e ranking, identifica a data do último sucesso e explica a falha. Com cache frio e falha, mostrar erro e permitir nova tentativa, sem exibir mensagem de sucesso vazio. Para limite conhecido, indicar horário local da próxima tentativa e habilitar o botão nesse horário. Avisos de estado devem ser anunciados por região de status acessível.

## Reprodução em localhost e critérios de aceite

Interfaces de execução a entregar na etapa 3 (comandos a partir da raiz, no ambiente Python do projeto). GITHUB_API_BASE aponta para o provedor local durante o QA. O simulador controlado pelo QA deve ler a amostra, emular lista paginada, detalhes e README e expor controle de cenário apenas em seu próprio processo local. O backend normal usa https://api.github.com. A porta 8011 é exclusiva do simulador.

```bash
python3 pesquisa/conferir.py
python3 -m tests.github_stub --host 127.0.0.1 --port 8011
# Em outro processo
GITHUB_API_BASE=http://127.0.0.1:8011 CACHE_TTL_SECONDS=2 python3 -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
# Em outro processo
curl -sS -X PUT --data 'amostra' http://localhost:8011/cenario
curl -i http://localhost:8000/api/v1/catalogo
curl -sS -X PUT --data 'indisponivel' http://localhost:8011/cenario
sleep 2.1
curl -i http://localhost:8000/api/v1/catalogo
```

O controle PUT aceita texto simples amostra, vazio, indisponivel (503), limite (403, saldo 0, reset em 5 segundos), fork e parcial. Em amostra, dividir os 10 itens em duas páginas com Link e fornecer README do projeto RPG. Em fork, acrescentar cópia com id e nome distintos, fork=true e C=100000. Em parcial, primeira página válida, segunda retorna 503. Registrar chamadas no simulador para conferir paginação e cache. Para cenário frio, escolher cenário e reiniciar apenas o backend. Para recuperação, selecionar amostra e consultar após eventual prazo de limite.

| ID | Condição inicial | Ação | Resultado esperado |
|---|---|---|---|
| A01 | Sessões novas, aba visível, movimento normal; variantes amostra, vazio e 503 frio | Sem clique ou tecla, atrasar separadamente catálogo e recurso visual por 2 s, alternando qual termina por último. Registrar DOM, contadores e vídeo. Com áudio permitido, capturar tela e saída com relógio comum a pelo menos 60 fps, no primeiro ensaio a frio e em cinco repetições. | Antes de liberar a última dependência, zero quadros de entrada. No primeiro quadro já existem os cartões/ranking ou a mensagem final. Uma preparação, um corte, duas metades, uma revelação. Em cada ensaio audível, diferença absoluta entre quadro de impacto e início do transiente **≤ 80 ms**. Repetir GET, redimensionar ou tocar teclas após abertura não repete a entrada. |
| A02 | Áudio permitido e saída física identificada | Observar a entrada automática; ouvir impacto e trilha, silenciar, reativar por teclado e silenciar novamente. Repetir silenciando ainda na carga lenta. | Um impacto na pose 3 quando habilitado; música após abertura; silêncio quando silenciado; retomada sem sobreposição. Registrar escuta, ganho e contagem de trilhas. Controle e rótulo correspondem ao som. |
| A03 | Em sessões distintas, forçar política de autoplay, rejeição de resume(), ausência de AudioContext e movimento reduzido antes do carregamento | Aguardar entrada. Em bloqueio, tentar Ativar som; testar rejeição e depois recuperação com permissão. | Bloqueio permite a animação e oferece Ativar som. Rejeição ou ausência produz indicação visível de indisponibilidade; recuperação inicia só a trilha e atualiza o controle. Movimento reduzido revela após prontidão, com zero cortes e impactos. |
| A04 | Projetos aberto, seção com fragmento e link de um cartão abaixo da primeira dobra focado | Registrar fragmento, scrollY, foco e contador de cortes. Confirmar href real; no navegador de teste, interceptar a navegação a esse URL e responder com um documento HTML mínimo local, sem tráfego externo. Acionar link com Enter, confirmar documento de destino e usar Voltar. Repetir com e sem bfcache. Testar nove âncoras, ranking e Tab/Shift+Tab. | Mesma aba, seção e cartão; diferença de scrollY ≤ 2 px com mesmo viewport e amostra. Foco no link original; zero novos cortes. Teclado alcança seções, rankings e áudio com foco visível. |
| A05 | Tela de 320 px e tela desktop | Percorrer todas as seções e contatos | Conteúdo acima íntegro, legível, sem rolagem horizontal. Endereços de contato correspondem aos dados de Pedro. |
| A06 | Cache frio, cenário amostra | GET catálogo e abrir Projetos | 200, 10 projetos únicos, zero forks, três mapas vazios. As duas páginas foram lidas. Os dois objetos de exemplo conferem. Mapas vazios exibem “Nenhuma linguagem detectada”. Resumo RPG vincula a fonte. |
| A07 | Amostra carregada | Alternar Bytes e Número de projetos | Total 214522 bytes. C lidera em bytes com 69771 (32,52%). HTML lidera em presença com 3. Python tem 24134 bytes em 2 projetos. |
| A08 | Cenário fork, cache frio | GET catálogo | 11 itens; fork identificado na interface. Mesmo total de bytes, percentuais e presenças de A07. |
| A09 | Amostra em cache, TTL de 2 s | Mudar para vazio e repetir GET antes e depois de 2 s | Antes: 10 itens, mesmas datas, contador externo inalterado. Depois: 200, listas vazias, zero bytes, novas datas, mensagens de vazio. |
| A10 | Cache frio com vazio | Consultar duas vezes dentro do TTL | 200 nas duas, um único ciclo de coleta, sem aviso ou divisão por zero. |
| A11 | Cache frio, indisponivel ou limite | Abrir Projetos em cada cenário | 503 ou 429 e corpo erro. Mensagem em português, perfil acessível, data de nova tentativa no limite. Nenhum cartão histórico. |
| A12 | Amostra expirada | Repetir GET separadamente com indisponivel, parcial e limite | 200 desatualizado, 10 itens, ranking e datas do último sucesso preservados. Aviso distingue falha e limite. GET dentro do bloqueio não toca o provedor. |
| A13 | Falha visível | Restaurar amostra e acionar Tentar novamente após o prazo | 200 atual, aviso null, cartões visíveis e data de consulta renovada. |
| A14 | Amostra expirada, requisições concorrentes | Disparar dois GET simultâneos | Um ciclo de atualização completa; ambos recebem o mesmo conjunto íntegro. |
| A15 | README ausente ou sem explicação e descrição vazia no cliente de teste | Montar projeto com cada variante | Origem lacuna, fonte null, resumo “Finalidade não documentada”. Erro transitório no detalhe preserva o cache. |
| A16 | Aplicação local aberta | Inspecionar rede ao entrar, navegar, reproduzir áudio e carregar dados em modo simulado | Página, recursos e API servidos em loopback. No teste A04, interceptar o documento de destino antes de qualquer acesso externo e cumprir a navegação com HTML servido pelo teste. |
| A17 | Backend ativo | Enviar POST ao catálogo e GET a rota inexistente | 405 e 404, respectivamente. |

QA registra para cada ID o cenário, passo executado, resultado e evidência. Para A01, conferir a saída audível e registrar os instantes dos impactos e dos quadros visuais na mesma base de tempo. Para A02, verificar também o ganho após o clique. A entrega requer evidência local dos critérios obrigatórios.
