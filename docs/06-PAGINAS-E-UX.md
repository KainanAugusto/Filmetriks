# 06 — Páginas e UX

Este documento define **o que cada página faz, de quais dados ela vive e quais estados ela precisa cobrir**. A direção visual é de [`design.md`](design.md) — os dois documentos são complementares e nenhum substitui o outro.

Regra: um estado listado aqui e não implementado é bug, não pendência de design.

Toda página vive só do que a API própria entrega, pronto para renderizar: o frontend formata e diagrama, nunca soma, conta, ordena ou interpola ([ADR 0008](adr/0008-somente-api-sem-banco.md)).

---

## Inventário

| Rota | Papel | Endpoints |
|---|---|---|
| `/` | Entrada: cartela, busca, a referência ao vivo, a curva de notas; *Em cartaz*; *Seleção oficial* × *Em alta hoje*; gêneros | `/analytics/overview`, `/movies/now-playing`, `/movies/search` |
| `/movies/[id]` | Página do filme | `/movies/:id`, `/movies/:id/similar`, `/movies/:id/extras`; `/movies/:id/score` se o painel desenhar as curvas (só filme elegível) |
| `/movies/[id]/score` | A conta aberta do score | `/movies/:id/score` |
| `/people/[id]` | Pessoa — ator e/ou diretor | `/people/:id` |
| `/analytics` | Painel com filtros | `/analytics/genres`, `/analytics/languages`, `/analytics/releases-per-year`, `/analytics/countries?limit=12` |
| `/map` | Mapa mundial (`?country=XX`) | `/analytics/countries`, `/analytics/countries/:code` |
| `/discover` | Recomendações a partir de 3–5 escolhas (`?picks=`) | `/movies/search`, `/movies/:id` de cada escolha, `/analytics/overview` (sugestões), `POST /recommendations` |
| `/compare` | Filmes lado a lado (`?ids=`) | `/movies/compare`, `/movies/search` |
| `/method` | *Como medimos* | `/analytics/overview` |
| 404 | Não encontrado, com busca | `/movies/search` |

Rotas prefixadas por locale: `/pt-BR/movies/157336`. Detalhes em [`07-I18N.md`](07-I18N.md).

**O que não existe, e por quê.** Gráfico de histórico de momentum, "subindo esta semana" e posição no ranking geral ("#7 de 23.468") saíram do produto com o [ADR 0008](adr/0008-somente-api-sem-banco.md): o TMDB não guarda série temporal, não há onde guardar, e um ranking geral exige o score de todos os filmes ao mesmo tempo. Nenhuma página reserva espaço para eles.

---

## `/` — Home

**Trabalho da página:** deixar claro em cinco segundos que isto não é um catálogo. A busca precisa estar acessível de imediato; o diferencial analítico precisa aparecer sem exigir scroll longo.

Blocos:
- **Hero:** cartela de título, busca, os números da referência ao vivo (`N` elegíveis, `C`, data do cálculo) e a curva de distribuição de notas dos elegíveis (`ratingHistogram`) com `C` marcado — o centro para onde o prior puxa cada nota.
- **Em cartaz:** `/movies/now-playing`, Brasil em pt-BR, EUA em en-US. A maioria das estreias está *Fora de competição* (menos de 100 votos) e aparece assim, não escondida.
- ***Seleção oficial* × *Em alta hoje*, lado a lado.** A Seleção é o top 10 pelo Filmetriks Score entre `poolSize` candidatos — a tela diz sobre quantos. *Em alta hoje* é a lista de tendência do dia do TMDB, na ordem do TMDB. **As duas não são a mesma lista, e a diferença é o argumento do produto:** uma mede qualidade corrigida, a outra atenção de hoje. Se parecerem iguais, o score está errado.
- **Gêneros:** os 5 gêneros com mais elegíveis, com a fatia de nota ≥ 7.

Estados: loading por bloco (skeleton) · erro na API (mensagem com retry, não tela branca) · busca sem resultado · nenhum filme em cartaz na região.

---

## `/movies/[id]` — Filme

**Trabalho da página:** apresentar o filme e o número próprio, com a conta a um clique de distância.

Blocos, nesta ordem:
- **Hero** que se expande com o scroll, quando há `backdropPath`; sem backdrop, o layout de pôster.
- **Ficha técnica:** país · ano · duração · idioma original, em caixa-alta condensada; gêneros, diretor.
- **Painel do score:** o Filmetriks Score com link para `/movies/[id]/score` e os três eixos — como número, ou como posição nas curvas pequenas do [`design.md`](design.md), cujos pontos vêm prontos de `/movies/:id/score` — ou o bloco *Fora de competição*.
- **Selo de estreia recente**, com o texto no próprio selo.
- **Dados brutos do TMDB:** `voteAverage`, `voteCount`, `popularity`.
- **Trailer:** o player do YouTube só carrega no clique — antes disso, nenhum iframe e nenhuma request ao YouTube.
- **Onde assistir:** a região padrão do locale (`region`) e um seletor com `availableRegions` — já nomeadas e ordenadas pela API, sempre com a região mostrada entre elas —, com a atribuição à JustWatch obrigatória.
- **Elenco** (top 10), com link para `/people/[id]`.
- **Similares, com o *porquê*** (`sharedFeatures`).
- **Reviews**, rotuladas quando vêm em inglês porque o locale não tem nenhuma.

Os três eixos exibem `qualityScore` (0–10), `engagementPct` e `momentumPct` (0–1 → %). **Nunca rotular nenhum deles como "crítica"** — nenhum é. Rótulos corretos: *Audience Rating*, *Engagement*, *Momentum*.

### Estados obrigatórios

| Estado | Condição | Comportamento |
|---|---|---|
| **Completo** | `eligible: true` | Tudo renderiza |
| **Fora de competição** | `eligible: false` | Dados do TMDB renderizam normal. No lugar do score, um bloco explicando: *fora de competição — o filme ainda não tem 100 votos (ou não tem data de lançamento), e por isso não recebe Filmetriks Score* — com link para `/method`. Seção de similares ausente, não vazia. **Não é tela de erro** |
| **Estreia recente** | `isProvisional: true` | Score renderiza com o selo *Estreia recente — o score ainda vai se mover*, legível sem tooltip |
| **Sem sinopse no locale** | `overview: null` | Com `overviewFallback`: a sinopse em inglês, com o rótulo *"Sinopse disponível apenas em inglês"*. Sem fallback: seção omitida. Ver [`07-I18N.md`](07-I18N.md) |
| **Sem trailer** | `trailer: null` | Omitir a seção. Sem placeholder |
| **Sem provedor na região** | `watchProviders: null` | Mensagem curta com o nome da região; o seletor continua disponível — `availableRegions` traz sempre ao menos a região mostrada |
| **Reviews em inglês** | `reviews.locale` ≠ locale da página | Rótulo explícito de idioma |
| **Sem reviews** | `reviews.totalResults: 0` | Omitir a seção |
| **Sem similares** | `[]` | Mensagem curta, não erro |
| **Sem pôster** | `posterPath: null` | Fallback próprio, não imagem quebrada |
| **404** | `movie-not-found` | Página de não encontrado com busca |

O estado *Fora de competição* é o mais importante desta lista. É consequência direta da Regra 4 aplicada ao vivo ([ADR 0008](adr/0008-somente-api-sem-banco.md)), e a forma de apresentá-lo é o que diferencia "limitação assumida" de "produto quebrado". Tratar como erro seria mentir sobre o design.

---

## `/movies/[id]/score` — Breakdown

**Trabalho da página:** deixar o visitante refazer a conta no papel e chegar no mesmo número.

Blocos:
- **A fórmula com os números do filme:** `FS = 100 × (0,55 × Q_norm + 0,25 × E + 0,20 × M)`, preenchida — os pesos vêm de `components[].weight`, não digitados na página.
- **Três capítulos numerados** — 01 Nota do público, 02 Engajamento, 03 Momentum —, cada um com valor cru, normalizado, peso, contribuição, inputs (na nota do público, quanto de `Q` são os votos do próprio filme: `ownWeight` = v/(v+m)) e a sua curva, pronta em `curves`: o histograma de notas com a nota crua, `C` e o `Q` corrigido marcados; a curva acumulada de votos e a de popularidade, com o filme no percentil exato.
- **A soma conferindo:** as três contribuições somam o `filmetriksScore`.
- **As constantes da referência, com data:** `C`, `m`, `N`, `computedAt`.
- **O que ficou de fora de propósito:** recência como termo positivo, popularidade de gênero, nota de crítica — com o porquê ([Regra 1](02-REGRAS-DE-NEGOCIO.md#rejeitado--e-por-quê)).

Precisa incluir prosa explicando **por que** cada componente existe — sobretudo o prior bayesiano, que é o que impede um filme de 3 votos de liderar.

Esta é a peça central do produto. Não deve ser um `<table>` escondido numa aba.

Estados: `movie-not-eligible` → a explicação de *Fora de competição*, não erro genérico · estreia recente → o selo · `movie-not-found` → 404 com busca.

---

## `/people/[id]` — Pessoa

Rota única para ator e diretor ([ADR 0006](adr/0006-pagina-unica-para-pessoas.md)). A página se adapta: quem só atuou vê o cartão de elenco; quem só dirigiu vê o de direção; quem fez as duas coisas vê os dois com números separados.

**Trabalho da página:** uma *Retrospectiva* — a carreira lida filme a filme, com a nota de cada um e o que ela significa.

Blocos, nesta ordem:
- **Identidade:** retrato (ou iniciais), *Retrospectiva* · departamento pelo qual a pessoa é conhecida, o nome e a linha de vida — nascimento (com o local, quando existe), morte, e os anos de crédito (`activeYears`).
- **Biografia:** os dois primeiros parágrafos; havendo mais, *Ler a biografia inteira* abre o resto. Sem biografia no locale e com `biographyFallback`, o texto em inglês, rotulado *"Biografia disponível apenas em inglês."* e marcado `lang="en"` — a mesma regra da sinopse ([`07-I18N.md`](07-I18N.md)).
- **Em números:** um cartão por papel (direção, atuação) com a contagem de filmes, a média no TMDB (só filmes com 50+ votos) ou *Amostra insuficiente*, e o melhor avaliado; ao lado, os gêneros mais frequentes, cada um com a contagem, a média e uma barra.
- **Carreira em notas:** dispersão de `careerPoints` — ano × média no TMDB, tamanho do ponto pelo número de votos, cor por papel. O `bestMovie` do papel principal (direção quando `knownForDepartment` é `Directing`, senão atuação) leva rótulo direto; hover mostra o filme; clique abre a página dele.
- **Filmografia:** a `timeline` na ordem da API — cronológica —, agrupada por ano, com personagem e score de cada crédito. Filtro por papel quando há os dois; os 30 primeiros e *Mostrar os N créditos restantes*. Filtro e corte são estado de tela: entradas, scores e ordem são os da API.

### Estados obrigatórios

| Estado | Condição | Comportamento |
|---|---|---|
| **Só elenco** | `asDirector: null` | Omitir o cartão de direção; sem filtro de papel |
| **Só direção** | `asCast: null` | Omitir o cartão de elenco; sem filtro de papel |
| **Amostra insuficiente** | `averageRating: null` | Mostrar *"Amostra insuficiente"* com o motivo (menos de 3 filmes com 50+ votos), **nunca** uma média de 1 filme |
| **Sem foto** | `profilePath: null` | Fallback com iniciais |
| **Biografia só em inglês** | `biography: null` e `biographyFallback` | O texto em inglês com o rótulo explícito |
| **Sem biografia** | `biography: null` e `biographyFallback: null` | O bloco fica, com *"O TMDB não tem biografia desta pessoa neste idioma."* |
| **Carreira curta** | menos de 3 itens em `careerPoints` | Sem gráfico: uma frase dizendo que são poucos filmes avaliados, e que eles estão na filmografia logo abaixo |
| **Sem créditos datados** | `timeline: []` | Sem gráfico; a filmografia diz que o TMDB não lista filme com data de lançamento para a pessoa |
| **Crédito fora de competição** | `filmetriksScore: null` na timeline | Sem score, sem zero |
| **404** | `person-not-found` | Página de não encontrado com busca |
| **TMDB fora** | `tmdb-unavailable` | Mensagem com retry |

O estado de amostra insuficiente vale rigor: exibir "nota média 9.2" baseada em um filme é o mesmo erro estatístico que o score corrige na Regra 1. Seria incoerente.

---

## `/analytics` — Painel

Uma linha de filtros acima dos gráficos, exatamente os parâmetros que o contrato aceita ([`04-API-CONTRATO.md`](04-API-CONTRATO.md)) — nenhum além destes:

- **Intervalo de anos** (`fromYear`/`toYear`, de 1900 ao ano corrente) — afeta o gráfico de gêneros e o de filmes por ano e década.
- **Idioma original** (`language`), um combobox com busca alimentado por `/analytics/languages`, que já vem nomeado e ordenado no locale — afeta só o gráfico de gêneros.

Aplicar os filtros só reescreve a URL (`?fromYear=&toYear=&language=`): a página, no servidor, lê os parâmetros e pede o recorte à API; nada é filtrado no browser. Parâmetro malformado ou intervalo invertido é ignorado — nunca vira página de erro.

Gráficos:

| Gráfico | Forma | Fonte | `source` |
|---|---|---|---|
| Parcela com nota ≥ 7 por gênero | barras horizontais na escala absoluta de 0 a 100% (`wellRatedShare`), na ordem da API, com a contagem de elegíveis do recorte | `/analytics/genres` | `tmdb-eligible` |
| Filmes lançados por ano | colunas (Recharts); o ano corrente no mesmo tom, mais claro, e nomeado no tooltip | `/analytics/releases-per-year` | `tmdb-global` |
| Filmes lançados por década | colunas; a década parcial mais clara | a mesma resposta (`decades`) | `tmdb-global` |
| Países com mais filmes | os 12 primeiros em barras, com posição, e link *Ver todos os países no mapa* | `/analytics/countries?limit=12` | `tmdb-global` |

Cada gráfico tem rótulo de origem e uma visão em tabela com os mesmos números.

**Todo gráfico precisa rotular a origem dos dados:** `tmdb-global` → *"Todo o TMDB"*; `tmdb-eligible` → *"Filmes com 100+ votos no TMDB"* (mensagens `common.sourceGlobal` e `common.sourceEligible`). Nunca misturar as duas escalas no mesmo gráfico: um eixo com contagem global e outro com fatia dos elegíveis, no mesmo cartão, induz o leitor a comparar coisas incomparáveis.

**Pendência de contrato resolvida em 2026-10-10:** `/analytics/countries` devolvia os países em ordem de código ISO, e o ranking precisaria ordenar no browser — o que viola a regra dura 13. Hoje a API devolve por contagem decrescente e aceita `limit`; a página pede os 12 primeiros e não ordena nada.

Estados: loading por gráfico (skeleton por seção, sem bloquear a página inteira) · erro por gráfico (*"Este gráfico não carregou"*, com retry) · filtro sem resultado (*"nenhum filme elegível corresponde a esses filtros"*, com sugestão de afrouxar) · gênero com `wellRatedShare: null` (menos de 10 filmes no escopo) marcado como amostra pequena, sem barra · contagem `datedOnly` marcada com asterisco e nota.

---

## `/map` — Mapa mundial

`/map?country=XX`. Choropleth de todo filme do TMDB por país de origem (`tmdb-global`). A cor de cada país é o `bucket` que a API calculou; a página só pinta e cuida da seleção.

**Geometria.** Natural Earth 50m (`world-atlas`), simplificada com `topojson-simplify` e pré-projetada em Equal Earth — projeção de área igual, base honesta para choropleth — com 960 de largura, **no build**, por `apps/web/scripts/build-world-map.mjs` (`pnpm --filter web map:build`). A saída, `apps/web/src/data/world-map.json`, é versionada: 234 países (sem a Antártida), ~169 KB. País com menos de 6 px² de área também é desenhado como ponto, para o clique alcançá-lo. Detalhes em [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md#mapa--svg-pré-projetado-no-build).

**Renderização.** O SVG é renderizado no servidor — nenhuma geometria vai no bundle de JavaScript, nada é projetado no browser. A camada de cliente (`components/map/map-explorer.tsx`) faz:
- **tooltip** no hover, com nome e contagem;
- **contorno da seleção** desenhado por um `<use>` do próprio caminho do país, por cima de todos;
- **seletor de país com busca**, para teclado e telas pequenas — lista na ordem da API (mais filmes primeiro), com a contagem;
- **sincronia com a URL** (`?country=`, por `history.replaceState`), para a vista poder ser linkada; `Esc` limpa a seleção;
- no celular, o mapa tem largura mínima e rola na horizontal: a seleção **rola o mapa até o país** e a página até o painel;
- o **painel de detalhe**, de `GET /analytics/countries/:code`, com dois blocos rotulados separadamente: todo o TMDB (`tmdb-global`) e os filmes com 100+ votos (`tmdb-eligible`) — quantos, a fatia com nota ≥ 7 e o top 10 pelo nosso score.

**Cor.** `bucket` 0–5 → `--seq-1` … `--seq-6`, a rampa sequencial de tungstênio do [`design.md`](design.md). O passo `--seq-0` é pulado: fica perto demais da superfície para ler como dado. *Sem dado* = `--muted`. Assim a rampa de 7 passos do `design.md` acomoda os 6 buckets da API, e "sem dado" nunca se confunde com o passo mais baixo.

- **Legenda** em potências de dez, de `scale.thresholds`: 1–9 · 10–99 · 100–999 · 1.000–9.999 · 10.000–99.999 · 100.000+ · *Sem dado*.
- **Nota de rodapé** (asterisco) quando há país com `datedOnly: true`: a contagem não inclui filmes sem data de lançamento.
- **Tabela** *Todos os países*, com todos, na ordem da API.

Estados: país sem dado (`--muted`, **diferente de zero** — zero real é o bucket 0, o primeiro passo da rampa) · toque sem hover (o toque seleciona e abre o painel) · painel carregando (skeleton) · painel com erro (mensagem com retry) · painel com `wellRatedShare: null` (amostra pequena) · país sem nenhum elegível (*"Ainda não há filmes elegíveis deste país."*) · teclado: os países do SVG não são focáveis — o caminho de teclado é o seletor com busca e a tabela · API fora (mensagem com retry no lugar do mapa).

---

## `/discover` — Recomendações

`/discover?picks=1,2,3`. As escolhas — até 5 — vivem **só na URL**: nada fica no `localStorage` nem no servidor, e o endereço pode ser compartilhado (a página diz isso). Id malformado ou repetido na URL é ignorado.

- **Busca enquanto digita**, pela nossa API (`/movies/search`, nunca o TMDB direto), a partir de 2 caracteres. Escolher um filme só reescreve a URL; o servidor renderiza tudo a partir dela. Só filmes elegíveis são selecionáveis — resultado com `eligible: false` aparece desabilitado com o motivo (*Fora de competição*); o já escolhido aparece marcado.
- **Bandeja** de 5 posições, com pôster, título e botão de remover (um link para a URL sem aquele id), e *Limpar escolhas*.
- **Sugestões**, enquanto há menos de 5 escolhas: a *Seleção oficial* de hoje (`/analytics/overview`) em grade — clicar adiciona.
- **Resultado**, a partir de 3 escolhas: o servidor chama `POST /recommendations` e renderiza a lista ranqueada — até 20 filmes, cada um com `matchPercent` (*afinidade*), `reasons` e *Porque você escolheu* (`becauseOf` resolvido para o título da escolha). As razões vêm da API, prontas, nunca inventadas no cliente.

Estados: menos de 3 escolhidos (contagem: *"Escolha mais 2 filmes"*) · 5 escolhidos (busca desabilitada, com aviso) · resultado carregando (skeleton com *"Medindo suas escolhas…"*) · escolha inválida (`422` → mensagem pedindo para tirar a escolha; na bandeja, a escolha não elegível que chegou por URL editada mostra o motivo) · TMDB fora (mensagem com retry) · resultado vazio · busca sem resultado · busca com erro (*Tentar de novo*) · limpar seleção.

---

## `/compare` — Comparação

`/compare?ids=157336,27205` — 2 a 4 **filmes**. Os ids vivem na URL, então a comparação pode ser compartilhada; id malformado ou repetido é ignorado e a lista é cortada em 4 antes de chamar a API. A busca é a mesma de `/discover` (aqui, filme fora de competição pode entrar).

Uma tabela com uma coluna por filme — pôster, título, ano e botão de remover no cabeçalho — e as métricas nas linhas: Filmetriks Score · o score em partes (barra empilhada das três `contributions`) · `Q` · engajamento · momentum · média no TMDB · votos · ano · duração · direção · gêneros. Acima dela, a referência usada (data e `N`).

O **líder de cada linha** vem pronto em `leaders`: o valor ganha um ponto de tungstênio e o texto *"Maior desta comparação"* para leitor de tela — nunca só a cor. A coluna das métricas é fixa (sticky) e, em tela estreita como a do celular, a tabela rola na horizontal.

Comparação de pessoas ficou fora desta iteração — decisão de escopo, não limitação técnica; ver [`08-ROADMAP.md`](08-ROADMAP.md).

Estados: menos de 2 ids (convite a adicionar, com o link de exemplo: três filmes de Christopher Nolan — *Interstellar*, *Inception*, *The Dark Knight*) · filme não elegível (as células de score mostram *Fora de competição — menos de 100 votos*, não erro) · id inexistente (`movie-not-found`; mensagem pedindo para tirar o filme da comparação) · TMDB fora (mensagem com retry).

---

## `/method` — Como medimos

**Trabalho da página:** explicar as regras de [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md) em linguagem de leitor, em seis passos, na ordem em que um filme os encontra: quem concorre (Regra 4), o score (Regra 1), a referência sem banco, lançamentos recentes (Regra 5), similaridade (Regra 2) e recomendações (Regra 3).

Ao lado, os números ao vivo de `/analytics/overview`: a referência de hoje — `N`, `C`, `m` e a data do cálculo — e as fórmulas, com os pesos lidos de `reference.weights`, nunca digitados na página. O passo do score leva um link de exemplo para a página de score do primeiro filme da *Seleção oficial* de hoje.

Inclui o que não medimos e por quê: nota de crítica (o TMDB não tem), histórico e ranking geral (sem banco, [ADR 0008](adr/0008-somente-api-sem-banco.md)). É o destino do link do bloco *Fora de competição*.

Estados: loading · API fora (as regras e as fórmulas continuam, sem o bloco da referência e sem o link de exemplo).

---

## 404

Mensagem no tom da interface e a busca de filmes, para o visitante seguir sem voltar.

---

## Estados transversais

Cobrir em **toda** página, sem exceção:

1. **Loading** — skeleton com a forma do conteúdo, não spinner centralizado. Enquanto o servidor espera a API, o skeleton vem de `loading.tsx`: `[locale]/` (a moldura genérica de página, que vale para toda rota sem um próprio), `movies/[id]/`, `movies/[id]/score/` e `people/[id]/`. Dentro da página, seções lentas têm o próprio skeleton via `Suspense` (gráficos de `/analytics`, resultado de `/discover`).
2. **Erro de API** — mensagem no tom da interface, dizendo o que aconteceu e oferecendo retry. Nunca stack trace, nunca tela branca. `tmdb-unavailable` diz que a fonte está fora, não que o filme não existe.
3. **Vazio** — convite para agir, não constatação de ausência.
4. **Offline / timeout** — TanStack Query com retry; após esgotar, ou com a query pausada, mensagem explícita.

Piso de qualidade, sem anunciar: responsivo até 375px · foco de teclado visível · `prefers-reduced-motion` respeitado · contraste AA · todo gráfico com alternativa textual acessível · gráfico SVG desenhado na largura real do contêiner, para o rótulo continuar legível no celular ([`10-FRONTEND-UI.md`](10-FRONTEND-UI.md#gráficos--recharts-3101)).

---

## Insumos para o `design.md`

O que segue são as restrições funcionais que a direção visual precisa acomodar. O menu técnico de componentes e animação — o que instalar, de onde copiar, o que é gratuito — está em [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md); este documento não repete aquele.

**Contratos que a direção não pode ignorar:**
- O breakdown do score é a peça central do produto e merece tratamento de destaque.
- *Seleção oficial* e *Em alta hoje* precisam ser visualmente distinguíveis — a diferença entre elas é o argumento do produto.
- Todo gráfico carrega seu rótulo de origem (`tmdb-global` vs `tmdb-eligible`).
- O estado *Fora de competição* precisa parecer decisão de design, não falha.
- O selo de estreia recente precisa ser legível sem tooltip em toque.
- Não há histórico nem ranking geral: nenhum slot para eles.

**O risco de identidade, explicitamente.** Os mockups da proposta original são barras de progresso ASCII e tabelas. Traduzidos ao pé da letra, o resultado é um dashboard de admin Tailwind — indistinguível de qualquer outro projeto de portfólio, e justamente o oposto do posicionamento em [`00-VISAO.md`](00-VISAO.md). Barra de progresso é o modo default de mostrar um número entre 0 e 1; não é o único.

O material visual próprio do assunto está em outro lugar: cartela de título, bloco de crédito, proporção de tela, tipografia de programa de festival, marcação de capítulo, tabela de montagem, folha de contato. O projeto é sobre cinema *medido* — há vocabulário visual tanto no cinema quanto na estatística, e nenhum dos dois é barra de progresso arredondada.


### Revisão de estados para publicação — 2026-10-10

- Busca global, seleção de filmes, painel de país e troca de região mostram a falta de conexão explicitamente; falha ao obter disponibilidade não é apresentada como ausência de oferta.
- A comparação permite limpar a seleção e remover filmes mesmo com apenas uma escolha ou um id inválido, sem depender da tabela ter carregado.
- Filme sem data de lançamento informa essa condição em *Fora de competição*; a mensagem não afirma que ele tem menos de 100 votos.
- A busca de seleção fecha ao clicar fora ou pressionar `Esc`, permite percorrer os resultados habilitados pelas setas e bloqueia escolhas repetidas durante a navegação.
