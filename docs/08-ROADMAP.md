# 08 — Roadmap

Fases sequenciais. Cada uma tem **critério de saída verificável** — não "está pronto quando parece pronto".

> **Leitura depois de 2026-10-08.** As Fases 0–6 foram construídas sobre um Postgres que o [ADR 0008](adr/0008-somente-api-sem-banco.md) removeu no mesmo dia em que o pipeline rodou pela primeira vez com dados reais. O texto de cada fase é registro histórico e fica como foi escrito, com uma nota do que mudou. O estado atual está no quadro abaixo e na seção [2026-10-08](#2026-10-08--dados-reais-e-a-virada-para-somente-api).

| Fase | Estado |
|---|---|
| 0 — Fundação | ✅ concluída · banco removido pelo ADR 0008 |
| 1 — Pipeline de dados | ✅ concluída com dados reais em 2026-10-08 · removida no mesmo dia |
| 2 — Score, página de filme e i18n | ✅ concluída · roda contra a API real desde 2026-10-08 |
| 3 — Similaridade | ✅ concluída · reimplementada ao vivo em 2026-10-08 |
| 4 — Pessoas | ✅ concluída · a primeira execução real, em 2026-10-08, achou 503 em toda página — corrigido |
| 5 — Analytics | ✅ concluída · refeita em 2026-10-08: contagens exatas além do teto de 20.001 |
| Polish visual | ✅ concluído |
| 6 — Recomendações | ✅ concluída · verificada com dados reais em 2026-10-08 |
| 7 — Acabamento | 🚧 em andamento · API e páginas prontas em 2026-10-10 · faltam deploy e README com screenshots |

---

## Fase 0 — Fundação ✅ concluída

> **Depois do ADR 0008:** o Postgres, o schema Prisma e a migration foram apagados, e o `docker-compose.yml` ficou com `api` e `web`. `GET /health` hoje responde `{ status, tmdb, reference }`. Das armadilhas abaixo, as de `DATABASE_URL` e da porta do Postgres não se aplicam mais; a do `tsBuildInfoFile`, a do `ValidationPipe`, a do `consistent-type-imports` (que vale para qualquer provider injetado, não só o `PrismaService`) e a do dark mode continuam valendo.

Documentação completa em `docs/` · `CLAUDE.md` · monorepo pnpm com `apps/api`, `apps/web`, `packages/shared` · `docker-compose.yml` (postgres, api, web) · schema Prisma + primeira migration · `.env.example` · ESLint flat config · atribuição TMDB no rodapé e no README.

**Saída:** `docker compose up -d postgres` sobe o banco · `GET /health` responde `{ status: "ok", database: "up", lastSync: null }` · a web renderiza e mostra o status da API · `pnpm --filter api db:migrate` aplica limpo num banco vazio · `pnpm lint`, `pnpm typecheck` e `pnpm test` passam.

**Verificado.** Migration aplicada de banco vazio (`DROP SCHEMA public CASCADE` → `prisma migrate deploy`) resultando em 15 tabelas. Página checada em dark e light, 1280px e 375px, sem overflow horizontal.

Cinco armadilhas encontradas e resolvidas, registradas porque cada uma volta a morder:

| Sintoma | Causa | Correção |
|---|---|---|
| `dist/` sem `main.js`, mas `tsc` reporta 0 erros | `incremental: true` grava `.tsbuildinfo` fora de `dist`; o `deleteOutDir` do Nest apaga `dist` e o tsc considera a build atualizada | `tsBuildInfoFile` dentro de `./dist` |
| `DATABASE_URL is not set` na API e no Prisma CLI | `.env` está na raiz, os dois rodam com cwd em `apps/api` | `envFilePath` explícito no `ConfigModule`; `dotenv` com path resolvido em `prisma.config.ts` |
| `class-validator is missing` | `ValidationPipe` global contradizia a decisão de validar com Zod | `ValidationPipe` removido — validação é Zod via `packages/shared` |
| ESLint exigindo `import type` no `PrismaService` | `consistent-type-imports` não distingue provider injetado de import type-only; aplicar o fix apaga o metadata e quebra a DI em runtime | Regra desligada só em `apps/api`, com o motivo no `eslint.config.mjs` |
| Texto quase invisível em dark mode | Tailwind 4 não define cores; o UA escolheu escuro no fundo e no texto | Base com `Canvas`/`CanvasText` — cores do próprio navegador, sem impor direção visual |

**Nota para a Fase 1:** `apps/api` roda `vitest --passWithNoTests`. A flag sai quando os testes do `score.calculator` existirem — a partir daí, ausência de teste tem que falhar.

**Porta do Postgres:** 5434 no host (`POSTGRES_PORT`), não 5432. Dentro da rede do Compose continua 5432.

**Fundação de UI adicionada em 2026-08-17** (fora de ordem em relação à Fase 2, a pedido do usuário — decisão em [ADR 0007](adr/0007-fontes-de-componentes-ui.md)): `shadcn init` rodado (preset `base-nova`, sobre Base UI, não Radix — ver [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md)) · `next-themes` com `ThemeProvider` seguindo o sistema, sem toggle visível ainda · `motion` e `gsap` instalados. Paleta e tipografia continuam placeholder do CLI (neutral + Geist), substituídas quando `design.md` existir — nenhuma decisão visual foi tomada, só infraestrutura. Verificado: build de produção do Next, dark/light, foco de teclado visível no `Button` do shadcn.

---

## Fase 1 — Pipeline de dados ✅ concluída com dados reais em 2026-10-08 · removida no mesmo dia

> **Depois do ADR 0008:** cliente TMDB, rate limit, retry e os testes do `score.calculator` continuam. Bootstrap, job incremental, `CorpusStats` e o score gravado foram apagados. O resultado da execução real, e por que ela foi a última, estão em [2026-10-08](#2026-10-08--dados-reais-e-a-virada-para-somente-api).

Cliente TMDB com rate limit, retry e log · job de bootstrap com checkpoint · job incremental · `CorpusStats` · cálculo de score · testes unitários do `score.calculator`.

Nada de UI nesta fase. O produto não existe se os dados estiverem errados, e é mais barato descobrir isso no `psql`.

**Saída:**

```bash
docker compose exec api pnpm run sync:bootstrap
docker compose exec postgres psql -U filmetriks -d filmetriks -c \
  "select title, vote_count, round(filmetriks_score::numeric,1) as fs
   from movies where indexed order by filmetriks_score desc limit 20;"
```

Passa se: ~20.000 linhas com `indexed = true` · o top 20 tem filmes reconhecivelmente bons · **nenhum item com `vote_count < 500` no top 20** (prova de que o prior bayesiano está agindo) · `corpus_stats` tem uma linha com `mean_vote_average` entre 6,0 e 7,0 · rodar o bootstrap duas vezes é idempotente.

---

## Fase 2 — Score, página de filme e i18n ✅ concluída

> **Depois do ADR 0008:** não há mais caminho "local" e "passthrough" — todo filme é lido do TMDB e medido contra a referência do dia; `indexed` virou `eligible`. O bloqueio desta fase (sem chave do TMDB) deixou de existir em 2026-10-08, quando o app passou a rodar contra a API real. O `db:seed-dev` citado abaixo foi apagado com o banco.

Endpoints `/movies/search`, `/movies/:id`, `/movies/:id/score`, `/analytics/overview` · home · página de filme · página de breakdown · `next-intl` com os dois locales.

**i18n entra aqui, não no final.** Retrofit de i18n em seis páginas custa mais que construir seis páginas bilíngues.

**Bloqueio conhecido:** `TMDB_ACCESS_TOKEN` seguia vazio quando esta fase foi implementada (Fase 1 nunca rodou o bootstrap de verdade). Busca e passthrough de filme fora do corpus dependem do TMDB e **não puderam ser testados contra a API real** — o código trata a ausência de chave corretamente (503 `tmdb-unavailable`, não crash), mas isso é diferente de confirmar que a chamada real funciona. Um `db:seed-dev` (script isolado, não faz parte do pipeline documentado — ver comentário no próprio arquivo) inseriu 6 filmes reais com métricas aproximadas de memória para exercitar o caminho indexado sem a chave.

**Saída, verificada com o seed:**

```bash
curl -s localhost:3001/movies/157336/score | jq '.filmetriksScore, ([.components[].contribution] | add)'
```

Passa se: os dois números são iguais na precisão exibida ✅ · `/movies/157336` renderiza os três eixos e o score ✅ · `/pt-BR/movies/157336` mostra título e sinopse em português, ou o aviso de sinopse só em inglês ✅ (testado nos dois casos — Interstellar tem tradução, Shawshank não) · request com `Accept-Language: pt-BR` cai em pt-BR sem prefixo manual ✅ · um id fora do corpus abre com o aviso de não-indexado, não com erro — ✅ na página de score (não depende do TMDB); ⚠️ na página de filme cai em `tmdb-unavailable` sem a chave, o que é o comportamento correto dado o bloqueio, mas o estado "não-indexado com dados completos da TMDB" só é visível com a chave configurada · `87.8` aparece como `87,8` em pt-BR ✅.

**Três bugs reais encontrados testando no browser — nenhum aparece em typecheck/lint/build:**

| Bug | Sintoma | Causa |
|---|---|---|
| Locale sempre en-US no next-intl | URL `/pt-BR`, `<html lang="pt-BR">` e formatação de número corretos, mas todo texto traduzido continuava em inglês | `getRequestConfig({ locale })` do next-intl chegava vazio nesta combinação Next 16.3/next-intl 4.13. Corrigido lendo via `next/root-params` (API introduzida em exatamente Next 16.3.0) como fallback — ver `apps/web/src/i18n/request.ts` e a armadilha de versão no `CLAUDE.md` |
| Data de lançamento um dia a menos | Shawshank (`1994-09-23` no banco) mostrava "22 de setembro" | `releaseDate` é `@db.Date` (meia-noite UTC); o servidor roda em `America/Sao_Paulo` (UTC-3), que sem `timeZone: 'UTC'` explícito no `Intl.DateTimeFormat` empurra a data um dia pra trás. Corrigido com `formatReleaseDate`/`formatReleaseYear` dedicados, separados de `formatDate` (que continua em hora local — correto para timestamps reais como `corpusStats.computedAt`) |
| Copy errada no erro de busca | Resultado de busca sem TMDB mostrava "não conseguimos carregar **este filme**" | Reaproveitei a mensagem `movie.unavailable` (escrita para a página de filme) na página de busca sem generalizar o texto. Corrigido removendo a referência a "este filme" da mensagem, que agora serve aos três contextos (filme, score, busca) |

**Confirmado na prática:** `middleware.ts` → `proxy.ts` do Next 16 funciona exatamente como documentado — o build lista `ƒ Proxy (Middleware)`, não `Middleware`.

Fim da Fase 2 = primeira fatia demonstrável. Falta rodar contra a chave real do TMDB para fechar de verdade — os três estados que dependem de passthrough (busca, filme fora do corpus, trailer) só têm a lógica de erro verificada, não o caminho feliz.

---

## Fase 3 — Similaridade ✅ concluída · reimplementada ao vivo em 2026-10-08

> **Depois do ADR 0008:** o texto abaixo descreve a versão com banco — candidatos por SQL, tabela `movie_similarity`, job semanal —, apagada. A regra vigente, com candidatos de duas listas do TMDB e a mesma fórmula, está na [Regra 2](02-REGRAS-DE-NEGOCIO.md#regra-2--similaridade-entre-filmes); a verificação ao vivo, em [2026-10-08](#2026-10-08--dados-reais-e-a-virada-para-somente-api). A lição sobre gênero resolvido na leitura, não guardado, continua: os vizinhos ficam em cache sem idioma, com gênero por id.

Query de geração de candidatos · `similarity.calculator` com testes · job semanal · endpoint `/movies/:id/similar` · seção de similares com o *porquê*.

**Saída:**

```bash
curl -s localhost:3001/movies/157336/similar | jq '.[0:5] | .[] | {title, similarity, sharedFeatures}'
```

Passa se: os cinco primeiros vizinhos de *Interstellar* são plausíveis (sci-fi, espaço, Nolan) · todo item traz `sharedFeatures` não-vazio · nenhum score é 1.0 · o próprio filme não aparece · o job completo termina em minutos, não horas · filme sem keywords ainda recebe vizinhos.

**Verificado com o seed de 6 filmes** (estendido com keywords e um elenco real compartilhado — Michael Caine em Interstellar/Inception/Dark Knight, a mesma trinca de colaborações com Nolan na vida real — especificamente para exercitar os termos de Jaccard de keyword e elenco, não só gênero):

- `curl localhost:3011/movies/157336/similar` → `[{ title: "Inception", similarity: 0.38, sharedFeatures: { genres: ["Adventure","Science Fiction"], keywords: [], director: "Christopher Nolan", cast: ["Michael Caine"] } }]` — conferi a conta na mão: `0,30×0 (keywords) + 0,30×0,5 (gêneros) + 0,15×0,2 (elenco) + 0,10×1 (diretor) + 0,05×0 (produtoras — nenhuma no seed) + 0,05×1 (década) + 0,05×~1 (qualidade)` = 0,38 ✅
- `/movies/155000/similar` (filme com `indexed=false`) → 404 `movie-not-indexed`, **sem precisar do TMDB** — mesmo princípio do endpoint de score
- **10 pares gravados no corpus de 6 filmes bateu exatamente** com a previsão manual: só pares com ≥2 gêneros em comum viram candidatos (Interstellar↔Inception; Godfather↔Shawshank↔Dark Knight↔Parasite entre si) — 5 pares não-direcionados × 2 direções = 10. Isso também confirma uma consequência real do algoritmo documentado: Interstellar e Dark Knight compartilham diretor (Nolan) e elenco (Caine), mas **não aparecem como similares um do outro**, porque a geração de candidatos filtra por gênero/keyword *antes* de considerar diretor/elenco — compartilhar diretor não basta se o par nunca vira candidato.
- Nenhum filme do seed compartilha keyword com outro (de propósito) e todos ainda recebem vizinhos via gênero/elenco/diretor — a invariante "filme sem keywords ainda recebe similares" ficou provada pelo desenho do próprio seed, não por acidente.

**Decisão de performance tomada durante a implementação, não antecipada no doc original:** persistir um `deleteMany`+`createMany` por filme dentro do loop teria significado ~40 mil round-trips ao banco num corpus de 20k filmes — não bate com "minutos, não horas". Reescrito para acumular todos os pares em memória, um `deleteMany` único com `movieId IN (...)`, e `createMany` em chunks de 2000. A carga de features (gêneros/keywords/elenco/produtoras de todo o corpus) também é uma única query no início do job, não uma por filme — o resto do job é só lookup em memória.

**Quarto bug real achado testando no browser (mesma categoria dos três da Fase 2 — nenhum aparece em typecheck/lint/build):** o job semanal gravava o nome do gênero já resolvido para inglês dentro de `sharedFeatures` (decisão original: gênero é a única feature de Rule 2 cujo nome depende de locale — keywords não têm tradução no modelo de dados, nomes de pessoa não mudam por idioma). Resultado visível: a página do filme em `/pt-BR` mostrava "Aventura, Drama, Ficção científica" no corpo e "Porque você gosta de: Adventure, Science Fiction" na seção de similares — a mesma informação, dois idiomas, na mesma tela. Corrigido separando armazenamento de apresentação: `MovieSimilarity.sharedFeatures.genres` agora guarda `{id, translations}` (o blob bruto, neutro de locale — tipo interno `StoredSharedFeatures` em `similarity.calculator.ts`, não confundir com o `SharedFeatures` público de `packages/shared`), e `movies.service.ts` resolve para o locale da requisição no momento da leitura, reaproveitando o mesmo `genreName()` helper que já fazia isso para a lista principal de gêneros do filme. Contrato público do endpoint (`docs/04-API-CONTRATO.md`) não mudou — continua `genres: string[]`; só a representação interna persistida mudou.

---

## Fase 4 — Pessoas ✅ concluída · primeira execução real em 2026-10-08

> **Depois do ADR 0008:** a primeira execução contra a API real, em 2026-10-08, achou toda página de pessoa respondendo 503 — `append_to_response=movie_credits` vem sem o `id` que o endpoint avulso tem. O teste de integração desta fase mockava o `TmdbClientService` já parseado, então nunca exercitou o schema: teste verde, produção quebrada. Corrigido, com teste de regressão contra a forma real em `tmdb.types.spec.ts`. A pessoa ganhou `birthday`, `deathday`, `placeOfBirth`, score por crédito na timeline e `careerPoints`, a série do gráfico de carreira pronta da API.

`/people/:id` com stats de carreira computadas do `movie_credits` · página adaptativa para ator, diretor ou ambos · timeline.

**Saída:** DiCaprio (só elenco) mostra apenas a seção de elenco · Nolan mostra as duas seções com números separados · uma pessoa com 2 filmes mostra *"amostra insuficiente"* em vez de média · nenhuma média calculada sobre menos de 3 filmes elegíveis.

**Diferença desta fase:** ao contrário de filme/score/similar, pessoa não tem substrato no banco — é passthrough puro (`docs/01-ARQUITETURA.md`). Sem chave TMDB, não existe *nenhum* caminho feliz testável contra a API real, nem via seed. Compensado com um teste de integração via `@nestjs/testing`, mockando `TmdbClientService` e exercitando o `PeopleService` real de ponta a ponta (DI → TMDB → `career-stats.calculator` real → resolução de gênero → shape de resposta) — mais rigoroso do que a verificação que os caminhos de passthrough de filme receberam nas fases anteriores, porque aqui era a única opção.

**Bug real pego pelo próprio teste de integração, não por rodar no browser:** `getPersonDetails` e `getGenres` rodavam em paralelo num `Promise.all`, mas só o primeiro tinha `.catch()` convertendo erro cru em `tmdb-unavailable`. Sem chave configurada, `getGenres` rejeitava sem tratamento e o `ProblemDetailsFilter` global devolvia `500 internal-error` em vez do `503 tmdb-unavailable` esperado — confirmado batendo direto no endpoint (`curl localhost:3011/people/525` antes da correção). Corrigido envolvendo as duas chamadas com o mesmo tratamento; adicionado um teste específico pro regressão (o mock original sempre retornava gêneros com sucesso, então não cobria esse ramo).

**Limpeza de i18n feita nesta fase:** a mensagem `movie.unavailable` — já genérica desde a correção de copy da Fase 2 — foi movida para `common.unavailable` e reusada por filme, score, busca e pessoa, em vez de duplicar a mesma string em quatro namespaces.

**Ponto de acabamento, não escopo novo:** elenco e diretor na página de filme agora linkam para `/people/:id` — a conexão natural entre as duas features que já existiam, cada uma isolada.

---

## Fase 5 — Analytics ✅ concluída · refeita em 2026-10-08

> **Depois do ADR 0008:** as séries `tmdb-global` estavam erradas sem aviso — o teto de 20.001 do `/discover` achatava todo ano desde 2012 numa linha reta. Toda contagem passou pelo `DiscoverCounter`. "Nota média por gênero" (do corpus) virou "fatia com nota ≥ 7 por gênero" (contagem exata, `tmdb-eligible`); o rótulo `corpus` deixou de existir; as décadas passaram a ser somadas na API, não no componente; entraram `/analytics/languages` e `/analytics/countries/:code`. Ver [2026-10-08](#2026-10-08--dados-reais-e-a-virada-para-somente-api).

`/analytics/genres`, `/analytics/releases-per-year`, `/analytics/countries` · `/genres` · dashboard com filtros · gráficos em Recharts.

**Saída:** todo gráfico exibe seu rótulo de origem (`tmdb-global` vs `corpus`) · nenhum cartão mistura as duas escalas · filtro sem resultado mostra estado vazio com sugestão · as contagens por ano vêm de `total_results`, sem linha adicional no banco.

**Correção de doc feita antes de escrever código, não depois:** a versão anterior deste projeto de `06-PAGINAS-E-UX.md` listava "gênero" e "país" como filtros e "nota média por país" como gráfico — nenhum dos três existe no contrato real de `04-API-CONTRATO.md`. Corrigido no próprio doc (com a razão registrada ali) antes de implementar a página, seguindo a disciplina desta sessão de nunca codificar contra uma inconsistência já percebida.

**Verificação do backend contra o seed real:** `/genres` devolve os 7 gêneros do seed · `/analytics/genres` agrega corretamente (`Drama: movieCount=5`, batendo com o seed) · `fromYear=2010` estreita para `movieCount=3` sem erro · `fromYear=2030` devolve lista vazia sem 500 · `/analytics/releases-per-year` e `/analytics/countries` devolvem `503 tmdb-unavailable` (não `500`), confirmando que o helper `withTmdbErrorMapping()` — extraído proativamente a partir do bug de `Promise.all` da Fase 4 — funcionou de primeira nesta fase, sem precisar de um segundo round de correção.

**Bug real achado no browser, não no `pnpm build` nem no typecheck (mesma categoria dos anteriores):** todo gráfico renderizava eixos e grid normais, mas as barras apareciam com altura ~0 — sem erro de console, sem falha de build, sem diferença nenhuma em `tsc`/`eslint`/`vitest`. Só ficou visível inspecionando o DOM diretamente (`document.querySelectorAll('.recharts-bar-rectangle path')` devolvia um `<g>` vazio no lugar do `<path>` da barra). Reproduzido com o exemplo oficial mínimo do Recharts (dados hardcoded, sem `ResponsiveContainer`, sem Suspense/RSC) tanto em 3.10.1 quanto em 2.15.4 — ou seja, não era peculiaridade deste código nem da versão. Causa: a animação de entrada das barras (crescer de 0 até o valor real) nunca avança do primeiro frame neste ambiente de dev/preview. Corrigido com `isAnimationActive={false}` no `<Bar>` de `simple-bar-chart.tsx`; mantido em Recharts 3.10.1 (versão ativamente mantida) em vez de fixar em 2.15.4 (que o próprio `pnpm add` avisa estar sem manutenção). Documentado como armadilha de versão no `CLAUDE.md` para qualquer `<Bar>` futuro.

**Decisão de leitura de dado, não de escopo:** "distribuição por década" reaproveita a mesma chamada de `/analytics/releases-per-year` (mesmo `source: "tmdb-global"`), agregada em década no componente do servidor — não é um endpoint novo, como já registrado em `06-PAGINAS-E-UX.md`.

---

## Polish visual — hero de filme e score scroll-driven ✅ concluída (verificação de scroll parcial — ver nota sobre limitação de ferramenta)

Fora da sequência de fases — pedido do usuário para uma passada de visual "bonito e avançado" usando as técnicas já aprovadas em `docs/10-FRONTEND-UI.md` (scroll trigger, pin, parallax, scroll progress) nas duas páginas mais centrais do produto: `/movies/[id]` e `/movies/[id]/score`. Planejado via `EnterPlanMode` com pesquisa ao vivo em reactbits.dev e skiper-ui.com (não de memória) antes de qualquer código.

**O que entrou:** hero full-bleed em `/movies/[id]` usando o componente gratuito "Scroll Expand" do React Bits (copiado em `components/effects/scroll-expand.tsx`, variante TS+Tailwind do próprio site para não introduzir CSS solto, regra dura #12) — a moldura pequena expande para tela cheia conforme rola, com o título por cima. Ativa só quando `movie.backdropPath` existe; cai no layout de pôster pequeno já existente quando não existe, sem inventar um terceiro estado. Barra de progresso de leitura (`ScrollProgressBar`) e reveal por card (`RevealOnScroll`) em `/movies/[id]/score`, ambos escritos direto com `motion`'s `useScroll`/`useSpring`/`whileInView` — sem copiar componente nenhum, já que a técnica é simples o bastante para não justificar isso. `motion` e `gsap` estavam instalados desde a Fase 0 mas nunca haviam sido usados em nenhum componente até agora.

**Pré-requisito descoberto e corrigido:** o seed de desenvolvimento (`apps/api/src/sync/seed-dev.ts`) gravava `posterPath`/`backdropPath` como `null` para todos os filmes — por isso nenhum pôster real apareceu em nenhum screenshot desta sessão até aqui. Corrigido com os paths reais dos 6 filmes do seed, obtidos consultando `themoviedb.org` (o site público, não a API autenticada) — não é dado fabricado (regra dura #6 é sobre eixos/métricas, não sobre o path de uma imagem que realmente existe no CDN do TMDB para aquele filme real).

**Verificado com sucesso no browser:** `/movies/157336/score` em pt-BR e en-US, claro e escuro — barra de progresso cresce suavemente com o scroll, os três cards (Nota do público/Engajamento/Momentum) revelam com fade+leve subida ao entrar na viewport, soma continua batendo com `filmetriksScore`. Estado inicial do hero em `/movies/157336` (moldura pequena centralizada com o backdrop real do filme) também confirmado visualmente.

**Limitação de verificação encontrada, não um bug de código:** o meio da transição de scroll do hero (`useWindowScroll` + `position: sticky` ocupando 100% da altura da viewport dentro de um container ~2.5× mais alto) não pôde ser confirmado visualmente nesta ferramenta de browser headless — a captura de screenshot mostra só uma fina tira da imagem em vez da moldura em expansão, mesmo com o layout matematicamente correto (`getBoundingClientRect`, `clip-path` computado e `z-index` todos conferidos manualmente em várias posições de scroll). Isolado com um teste mínimo (`position: sticky` + `clip-path` + `scale` com valores estáticos, sem nenhuma lógica de scroll) que renderizou perfeitamente na mesma ferramenta — ou seja, o problema é específico da combinação "sticky do tamanho da viewport inteira + RAF contínuo + documento bem mais alto que a janela", não do CSS/layout em si, que foi conferido correto em cada ponto testado. `Claude in Chrome` (Chrome real) não estava conectado nesta sessão para uma segunda fonte de verdade independente. Fica registrado aqui para o caso de outro agente esbarrar no mesmo padrão nesta mesma ferramenta — e como lembrete de pedir para o usuário confirmar visualmente num navegador real quando puder.

---

## Fase 6 — Recomendações ✅ concluída · verificada com dados reais em 2026-10-08

> **Depois do ADR 0008:** o `recommendations.repository.ts` (SQL sobre `movie_similarity`) foi substituído pela leitura dos similares ao vivo de cada escolha (cache de 24 h); o agregador puro e os seus testes ficaram. O critério de saída abaixo, que precisava do corpus real, foi verificado com dados reais em [2026-10-08](#2026-10-08--dados-reais-e-a-virada-para-somente-api).
>
> **Em 2026-10-10:** a seleção saiu do `localStorage` e foi para a URL (`/discover?picks=1,2,3`); a página passou a chamar `POST /recommendations` no servidor e a renderizar o resultado de lá. O `DiscoverFlow` client-side descrito abaixo não existe mais ([`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md#discover--recomendações)).

`POST /recommendations` · `/discover` com seleção em `localStorage`.

**Saída (critério original, precisa do corpus real de ~20k filmes para demonstrar a propriedade central):**

```bash
curl -s -X POST localhost:3001/recommendations \
  -H 'content-type: application/json' \
  -d '{"movieIds":[157336,329865,335984,438631]}' | jq '.[0:5] | .[] | {title, matchPercent, reasons}'
```

*(Interstellar, A Chegada, Blade Runner 2049, Duna)*

Passa se: o resultado é dominado por sci-fi cerebral, **não** pelos blockbusters mais populares do corpus · nenhum dos 4 escolhidos aparece na saída · todo item tem `reasons` não-vazio · id não indexado na entrada retorna 422 dizendo qual.

Se blockbuster vazar pro topo, o bug está nos pesos da similaridade, não no agregador.

**Implementação:** algoritmo da Regra 3 isolado em `apps/api/src/recommendations/recommendation.aggregator.ts` — função pura (soma por candidato, remove os próprios picks, corta em `RECOMMEND_RESULTS`, `matchPercent` arredondado, `reasons` pelas features mais frequentes entre os picks que contribuíram, `becauseOf` ordenado pelo pick mais forte primeiro), coberta por 7 testes unitários incluindo o caso que a Regra 3 existe pra evitar (soma vence média). `recommendations.repository.ts` busca os top-N vizinhos por pick numa única query com `ROW_NUMBER() OVER (PARTITION BY movie_id ...)`, reaproveitando o mesmo índice `(movie_id, score desc)` de `/movies/:id/similar`. `storedSharedFeaturesSchema` (antes duplicado dentro de `movies.service.ts`) foi extraído para `intelligence/similarity/shared-features.schema.ts` e passou a ser a fonte única também para `similarity.calculator.ts`, já que os dois módulos leem a mesma coluna.

**Verificado com o seed de 6 filmes, direto no backend:**

- `{movieIds:[157336,27205,155]}` (Interstellar, Inception, Dark Knight) → `Shawshank/Godfather/Parasite` com `matchPercent` 7–8%, `reasons: ["Drama","Crime"]`, `becauseOf:[155]` — o único candidato externo ao trio vem do cluster Drama/Crime do Dark Knight, já que Interstellar↔Inception são os dois únicos picks do cluster sci-fi do seed e por isso nunca aparecem como candidato um do outro (mesma mecânica documentada na Fase 3).
- Locale: o mesmo request com `?locale=pt-BR` devolve `reasons: ["Aventura","Ficção científica"]` em vez de `["Adventure","Science Fiction"]` para o candidato Inception (picks `[157336,238,278]`) — confirma que a resolução de gênero por locale, corrigida na Fase 3 para `/movies/:id/similar`, funciona igual aqui.
- `movieIds` com id fora do corpus → `422 invalid-recommendation-input`, mensagem cita o id.
- `movieIds` com 2 ids, ou com duplicata → `400 validation-failed` (erro estrutural do Zod, não de regra de negócio — distinção registrada em `04-API-CONTRATO.md`).

**`/discover` construído, mas o "golden path" de busca não pôde ser exercitado de ponta a ponta — mesmo bloqueio da Fase 2, não um bug novo:** a etapa de seleção busca via `/movies/search`, que é passthrough puro de TMDB; sem `TMDB_ACCESS_TOKEN`/`TMDB_API_KEY`, toda busca digitada retorna `503 tmdb-unavailable`. Compensado de duas formas: (1) o estado de erro da busca foi verificado de verdade — o texto correto e localizado aparece (`"Não conseguimos acessar o TMDB..."`), não a mensagem crua da API; (2) a etapa de **resultado** — a parte nova e não testada em nenhuma fase anterior — foi verificada contra o endpoint real gravando a seleção diretamente em `localStorage` (o mesmo mecanismo que a página lê no mount) e clicando "Ver recomendações", o que exercita `DiscoverFlow` → `postRecommendations` → API real → `RecommendationCard` de ponta a ponta sem precisar de TMDB, já que `/recommendations` nunca chama TMDB. Confirmado nos dois locales, claro/escuro e 375px: seleção (adicionar via clique, remover, contador com plural correto — *"Choose 1 more movie"* vs *"Choose 3 more movies"* —, limpar seleção persistindo em `localStorage`), resultado (`matchPercent`, `reasons` e `becauseOf` resolvido para o título do pick, ex. *"Because you picked: The Dark Knight"*), e "voltar para a seleção" preservando a seleção anterior.

**Bug real de UX encontrado no browser, categoria "não aparece em typecheck/lint/build" (mesma família dos anteriores) — e uma peculiaridade da ferramenta de browser que o expôs:** a primeira tentativa de busca ficava com `fetchStatus: "paused"` para sempre, sem skeleton, sem erro, sem nada — o TanStack Query (primeiro uso de client-side fetching neste projeto; até aqui tudo era Server Component) pausa o retry de uma query enquanto `focusManager.isFocused()` é falso, que por padrão cai para `document.visibilityState !== 'hidden'`. Esta aba do browser de teste reporta `visibilityState: "hidden"` mesmo sendo dirigida interativamente — o que nunca aconteceria com um usuário real interagindo com a página (documentado aqui para o caso de outro agente esbarrar no mesmo padrão nesta mesma ferramenta, mesma nota que a Fase 0 deixou sobre a limitação do scroll). Isso expôs uma lacuna real e não uma peculiaridade só da ferramenta: o doc (`06-PAGINAS-E-UX.md`, "Estados transversais") exige mensagem explícita de offline/timeout, e o comportamento padrão do TanStack (pausar em silêncio) não satisfazia isso. Corrigido com um estado visível para `fetchStatus === "paused"` / `mutation.isPaused` (`common.offline`, novo em `en-US.json`/`pt-BR.json`) tanto na busca quanto no envio da recomendação — sem mudar `networkMode`, que teria sido customização desnecessária e não resolveria o gate de `focusManager` de qualquer forma.

**Segundo ajuste, achado revisando o próprio código antes de considerar pronto:** o estado de erro da busca originalmente mostrava `error.message` cru (o detail da API) direto na tela, violando a convenção de `09-CONVENCOES.md` ("erro visível ao usuário sempre passa por i18n"). Corrigido para seguir o mesmo padrão já usado na home (`page.tsx`): checar `error.is('tmdb-unavailable')` e mostrar `common.unavailable.body` localizado.

**Primeira vez que `@tanstack/react-query` é usado de verdade neste projeto** (instalado desde a Fase 0, nunca conectado) — `QueryProvider` (`retry: 2`, conforme `09-CONVENCOES.md`) plugado em `[locale]/layout.tsx`. Também a primeira página com fetch client-side: `apps/web/src/lib/api-client.ts` é a contraparte de `lib/api.ts` que roda no browser via `NEXT_PUBLIC_API_URL`, já que `lib/api.ts` original é server-only (usa `API_URL` e `next: {revalidate}`, que não existem no browser).

---

## 2026-10-08 — Dados reais, e a virada para somente API

### 1. A primeira execução real, com banco

Com a chave do TMDB configurada, o pipeline da Fase 1 rodou pela primeira vez contra a API real:

| Etapa | Resultado |
|---|---|
| Enumerar os candidatos elegíveis (`/discover`, `vote_count.gte=100`) | 23.469 em 63 s |
| Carregar os filmes | 23.468 — uma falha: o filme 975225 tinha um membro de equipe sem `known_for_department`; schema corrigido |
| Score do corpus inteiro | ~1 s, com `UPDATE` em lote |
| Similaridade | 469.085 pares em ~2 min |

**Critério de saída da Fase 1: aprovado.** Top 20 por score: *The Shawshank Redemption* 92,9, *The Godfather* 92,7, *Schindler's List*, *The Godfather Part II*, *Project Hail Mary* (2026), *The Dark Knight*, *Interstellar*… · nenhum filme com menos de 500 votos no top 20 · `C` = 6,4769, dentro de 6,0–7,0.

O que a execução real achou:
- **1.412 filmes de um gênero só não tinham vizinho nenhum.** A geração de candidatos pedia ≥ 2 gêneros em comum (ou ≥ 2 keywords) — o caminho por gênero era impossível para quem tem um gênero só. Corrigido para `min(2, gêneros do filme)`.
- **Similaridade perto de 1,0 entre filmes-companheiros:** *Little Forest: Summer/Autumn* × *Little Forest: Winter/Spring* deu 0,9999; os dois *Pokémon* Black/White, também perto de 1. Real, não bug: são obras-companheiras, lançadas em par.
- **Título pt-BR errado:** *Cidade de Deus* aparecia como *City of God*, porque o TMDB deixa em branco o título pt-BR de filmes falados em português. Corrigido com a regra "título do locale → título original se o idioma bate → inglês" ([`07-I18N.md`](07-I18N.md)).

### 2. A virada

No mesmo dia, o autor decidiu: sem banco de dados ([ADR 0008](adr/0008-somente-api-sem-banco.md)). Foram apagados o Postgres, o Prisma, as migrations, os jobs de bootstrap, diário e semanal, snapshots e histórico, a `CorpusStats`, o leitor do arquivo de export, a geração de candidatos por SQL e a tabela de similaridade.

- O projeto antes da virada está em `.archive/pre-api-only-2026-10-08.tar.gz`, ignorado pelo `.gitignore` (o projeto ainda não está em git).
- O volume Docker `filmetriks_postgres-data` ainda existe na máquina. Apagar é decisão do usuário: `docker volume rm filmetriks_postgres-data`.
- O `docker-compose.yml` ficou com dois serviços, `api` e `web`; o `apps/api/Dockerfile`, sem passos de Prisma; o `.env.example`, só com as variáveis do TMDB, da API e da web.

### 3. O que a versão somente API mediu e achou

| Achado | Detalhe |
|---|---|
| Referência por contagens | 6,5 s · `N` = 23.531 · `C` = 6,474 contra 6,4769 exatos do banco (erro de 0,003) · *Interstellar* 91,64 nas duas formas |
| Teto de 20.001 do `/discover` | sem filtro, EUA, Brasil, Japão, todo ano desde 2012 e cada metade de 2023 voltavam exatamente 20.001 — as séries `tmdb-global` eram uma linha reta desde 2012. Com o `DiscoverCounter`: 2023 = 49.708 · 2024 = 54.089 · 2025 = 54.905 · 2026 (parcial) = 38.815 · década de 2010 = 267.435 · EUA = 414.404 · França = 68.348 · Reino Unido = 54.676 · Japão = 51.807 · Brasil = 28.006 |
| Ordem de popularidade do TMDB | não é monótona: a página 1 listou 927,2 antes de 957,9 → nós normalizados |
| `/movie/{id}/similar` do TMDB | rejeitado: para *Interstellar*, *Frankenstein Unbound*, *Lady Frankenstein*, *Barry Lyndon* |
| Similares ao vivo | *Interstellar* → *The Martian* 0,441 (o mesmo valor da era com banco), *A.I.* 0,394… · ~1,7 s a frio |
| Recomendações ao vivo | *Interstellar* + *A Chegada* + *Blade Runner 2049* + *Duna* → *The Hunger Games*, *Mad Max: Fury Road*, *The Martian*, *Dune: Part Two*, *A.I.*, *Solaris*, *The Matrix*… — dominado por ficção científica · ~3,5 s a frio |
| *Seleção oficial* | pool de 145 elegíveis · *The Shawshank Redemption* 92,9, *The Godfather* 92,7, *The Dark Knight* 91,9… |
| Pessoas | `append_to_response=movie_credits` vem sem `id` → toda página de pessoa respondia 503 até o schema aceitar. A Fase 4 nunca tinha rodado contra a API real |
| Cache | o Keyv serializa em JSON por padrão e transformava `Date` em string no cache hit — pego por teste antes de chegar à tela |
| Tamanho do payload | o detalhe cru de *Interstellar* chega a ~177 KB → o cache guarda o `MovieRecord` compacto, nunca o cru |

---

## Fase 7 — Acabamento 🚧 em andamento

| Entregável | Estado |
|---|---|
| `/compare` — filmes, 2 a 4 | ✅ 2026-10-10 · tabela com o líder de cada linha vindo da API (`leaders`). Comparação de pessoas **adiada** — decisão de escopo desta iteração, ver backlog |
| `/map` | ✅ 2026-10-10 · SVG pré-projetado no build (`pnpm --filter web map:build`), renderizado no servidor, com painel por país |
| `/method` — *Como medimos* | ✅ 2026-10-10 · seis passos, referência ao vivo, pesos lidos de `reference.weights` |
| `/discover` | ✅ refeita em 2026-10-10 · escolhas na URL, recomendações renderizadas no servidor |
| `/people/[id]` | ✅ refeita em 2026-10-10 · *Retrospectiva*, com biografia em inglês rotulada (`biographyFallback`) e gráfico de carreira |
| `/analytics` | ✅ refeita em 2026-10-10 · filtros na URL, gráficos com tabela equivalente, top 12 países vindo ordenado da API |
| Gráfico de histórico (`MovieSnapshot`) | **removido** pelo ADR 0008 — não há onde guardar série temporal |
| Deploy no servidor próprio | `docker compose` com `api` + `web` |
| README com screenshots | pendente |

**Saída:** roda no servidor via Docker Compose (`api` + `web`) · referência preparada no boot e às 08:30 UTC (`TMDB_REFERENCE_WARMUP_ENABLED=true` na EC2), séries sob demanda; aquecimento completo opt-in (`TMDB_WARMUP_ENABLED=true`) · `/health/live` responde sem consulta externa; após aquecimento, `/health` com `tmdb: "up"` e `reference` preenchida · atribuições do TMDB e da JustWatch visíveis.

**Pendências de contrato**, achadas revisando a documentação contra o código (2026-10-08):
- ~~`/analytics/countries` devolve os países em ordem de código ISO; o gráfico de países com mais filmes em `/analytics` precisa da ordem por contagem vinda da API (regra dura 13).~~ **Corrigido em 2026-10-10:** a API devolve por `movieCount` decrescente e aceita `limit` (1–300); `/analytics` pede `limit=12` e não ordena nada.
- ~~`SIMILARITY_RESULTS`, `RECOMMEND_MIN_PICKS` e `RECOMMEND_MAX_PICKS` existem em `constants.ts` mas não são importados~~ — corrigido em 2026-10-10: definidos em `packages/shared` junto dos schemas que os aplicam e reexportados por `constants.ts` ([Constantes do sistema](02-REGRAS-DE-NEGOCIO.md#constantes-do-sistema)).

**Corrigido em 2026-10-10** — comportamento de erro e horário dos jobs:

| Antes | Agora |
|---|---|
| `MovieRecordsService.getSome` engolia qualquer falha de um id e seguia com os outros: durante uma queda do TMDB, `POST /recommendations` via as escolhas "sumirem" e respondia `422 invalid-recommendation-input` | descarta só o id que o TMDB respondeu como inexistente (`movie-not-found`) e repassa qualquer outra falha — a queda responde `503 tmdb-unavailable` |
| Sem nenhuma referência do dia (boot com o TMDB fora ou sem chave), `ReferenceService.get()` deixava escapar o erro cru, e as rotas que pontuam respondiam `500 internal-error` | `503 tmdb-unavailable`, com o motivo no `detail`; a próxima requisição tenta calcular de novo |
| Os dois `@Cron` não declaravam fuso: 08:30/08:45 no relógio do processo — UTC no container, o fuso local em desenvolvimento | `@Cron('30 8 * * *', { timeZone: 'UTC' })` e `@Cron('45 8 * * *', { timeZone: 'UTC' })`: UTC em qualquer máquina |

Também em 2026-10-10, no contrato ([`04-API-CONTRATO.md`](04-API-CONTRATO.md)): `biographyFallback` em `/people/:id` · `leaders` em `/movies/compare` · `weights` em todo `reference` · `region` e `availableRegions` nomeadas em `/movies/:id/extras` · `ownWeight` nos inputs da qualidade em `/movies/:id/score` · nomes de país e idioma com inicial maiúscula nos dois locales.

---

## Fora de escopo — decidido, não pendente

| Item | Motivo | Referência |
|---|---|---|
| Séries de TV | Dobra contrato, regras e páginas sem dobrar o que o projeto demonstra | [`00-VISAO.md`](00-VISAO.md) |
| Autenticação e contas | Recomendação funciona stateless; auth adiciona superfície e telas sem sinal | [ADR 0003](adr/0003-sem-autenticacao.md) |
| Redis | Cache in-memory cobre a carga real | [ADR 0002](adr/0002-sem-redis-no-mvp.md) |
| Banco de dados, inclusive o substrato estatístico do ADR 0001 | A referência sai de contagens do TMDB; o resto é lido ao vivo. Voltar atrás só com ADR novo superando o 0008 | [ADR 0008](adr/0008-somente-api-sem-banco.md) |
| Espelhar o catálogo do TMDB | Guardar o que o TMDB já serve, ao custo de carga, disco e re-sync permanentes | [ADR 0001](adr/0001-postgres-substrato-nao-espelho.md), [ADR 0008](adr/0008-somente-api-sem-banco.md) |
| Histórico de momentum, "subindo esta semana" | O TMDB não guarda série temporal; sem banco, não há onde guardar | [ADR 0008](adr/0008-somente-api-sem-banco.md) |
| Ranking global ("#7 de 23.468") | Exige o score de todos os elegíveis de uma vez | [ADR 0008](adr/0008-somente-api-sem-banco.md) |
| Nota de crítica (RT / Metacritic) | O TMDB não fornece. Fabricar é pior que não ter | [ADR 0004](adr/0004-sem-nota-de-critica.md) |
| Embeddings, busca semântica | Similaridade content-based resolve e é explicável. ML aqui é complexidade sem ganho perceptível | [Regra 2](02-REGRAS-DE-NEGOCIO.md#regra-2--similaridade-entre-filmes) |
| Avaliações e listas do usuário | Dependem de auth | [ADR 0003](adr/0003-sem-autenticacao.md) |
| Rota separada para diretores | Mesma fonte de dado que ator; duas rotas = trabalho duplicado | [ADR 0006](adr/0006-pagina-unica-para-pessoas.md) |
| Worker separado / fila | Dois `@Cron` no processo da API resolvem: ~110 requests da referência e ~1.000 das séries globais por dia | [`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md) |
| Versionamento de URL (`/v1/`) | Consumidor único, monorepo, contrato tipado | [`04-API-CONTRATO.md`](04-API-CONTRATO.md) |

Esta lista é parte do valor do projeto. Saber o que **não** construir, e conseguir dizer por quê, é o sinal mais difícil de demonstrar num portfólio.

---

## Backlog condicionado

Não é "V3". São itens que entram **se** houver gatilho concreto, com o gatilho escrito:

| Item | Gatilho |
|---|---|
| Cache distribuído | Se houver mais de uma instância da API — hoje há uma |
| Comparação de pessoas em `/compare` | Um contrato próprio na API (pessoas alinhadas campo a campo) e um caso de uso que a página de pessoa não cubra |
| Enriquecimento por OMDb (RT / Metacritic) | Se o free tier de 1.000 req/dia deixar de ser limitante. Sem banco, cada nota seria lida ao vivo e cacheada como o resto: 1.000 req/dia seria o teto de filmes com nota de crítica por dia |
| Coleções / franquias | Quando existir feature que use, não antes |
