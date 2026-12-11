# 04 — Contrato da API

NestJS em `:3001`. Todos os schemas de request e response vivem em `packages/shared` como Zod: a API valida a entrada com eles (`ZodValidationPipe`) e tipa a saída com os tipos derivados; a web valida cada resposta com o mesmo schema antes de renderizar. Divergência de contrato vira erro de compilação ou de validação, não tela quebrada.

Não há banco ([ADR 0008](adr/0008-somente-api-sem-banco.md)): toda rota lê o TMDB ao vivo, através do cache. E toda resposta sai **pronta para renderizar** — a API soma, conta, ordena, faixa e nomeia; o frontend formata e diagrama ([ADR 0008](adr/0008-somente-api-sem-banco.md)).

`locale` é aceito em toda rota que devolve texto. Valores: `en-US` (padrão) ou `pt-BR`.

---

## Índice

| Rota | `Cache-Control` | Cache no servidor |
|---|---|---|
| `GET /movies/search` | `max-age=300` | 5 min |
| `GET /movies/now-playing` | `max-age=3600` | 6 h |
| `GET /movies/trending` | `max-age=1800` | 1 h |
| `GET /movies/compare` | `max-age=1800` | registros 6 h |
| `GET /movies/:id` | `max-age=1800` | registro 6 h |
| `GET /movies/:id/score` | `max-age=1800` | registro 6 h · referência 24 h |
| `GET /movies/:id/similar` | `max-age=3600` | 24 h |
| `GET /movies/:id/extras` | `max-age=3600` | 6 h |
| `GET /people/search` | `max-age=300` | 5 min |
| `GET /people/:id` | `max-age=3600` | 1 h |
| `POST /recommendations` | — | via similares (24 h) |
| `GET /analytics/overview` | `max-age=600` | seleção 24 h · em alta 1 h · gêneros 24 h |
| `GET /analytics/genres` | `max-age=3600` | 24 h |
| `GET /analytics/languages` | `max-age=86400` | lista 7 dias |
| `GET /analytics/releases-per-year` | `max-age=86400` | 24 h |
| `GET /analytics/countries` | `max-age=86400` | 24 h |
| `GET /analytics/countries/:code` | `max-age=3600` | 24 h |
| `GET /genres` | `max-age=86400` | 24 h |
| `GET /health` | — | — |
| `GET /health/live` | — | — |

Todo `Cache-Control` é `public`, com `max-age` nunca maior que o TTL do servidor. Chaves e TTLs em [`03-MODELO-DE-DADOS.md`](03-MODELO-DE-DADOS.md#cache--o-que-fica-em-memória-e-por-quanto-tempo).

Respostas de erro usam `Cache-Control: no-store`, substituindo o header da rota: uma indisponibilidade temporária do TMDB não pode continuar visível por horas depois da recuperação.

---

## Tipos que se repetem

```ts
// Um filme em qualquer lista. Score calculado com os campos que a própria lista do TMDB traz — zero request extra.
MovieCard = {
  id, title, releaseDate: Date | null, posterPath: string | null,
  voteAverage, voteCount,
  filmetriksScore: number | null,   // null = não elegível (Regra 4) — nunca 0, que seria um score real (ruim)
  eligible: boolean
}

// Resumo do score de um filme.
MovieScoreSummary = {
  filmetriksScore,                  // 0–100
  qualityScore,                     // Q, 0–10
  engagementPct, momentumPct,       // E e M, 0–1
  corpusMean,                       // C da referência usada — onde a nota do público marca a média
  referenceComputedAt: Date         // a referência do dia contra a qual foi medido
}

// A referência estatística do dia (Regra 1).
ReferenceSummary = { computedAt: Date, movieCount /* N */, meanVoteAverage /* C */, m,
                     weights: { quality, engagement, momentum } }   // os pesos do score (SCORE_WEIGHTS)
```

`weights` existe para que toda página que escreve a fórmula leia os pesos da API em vez de redigitá-los — mudou o peso em [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md) e em `constants.ts`, a fórmula na tela muda junto.

**Títulos.** Nas listas que vêm prontas do TMDB (busca, em cartaz, em alta, *Seleção oficial*, top de país, créditos de pessoa), o título é o que o TMDB devolve para `language={locale}`. Nas rotas montadas a partir do `MovieRecord` (detalhe, similares, recomendações, comparação), vale a regra de título de [`07-I18N.md`](07-I18N.md).

---

## Filmes

### `GET /movies/search`

```
?q=string (obrigatório, min 2 após trim) &page=int (1–500, padrão 1) &locale=
```

Passthrough de `/search/movie` do TMDB — sempre fresco, sem índice de busca a manter.

```ts
{ page, totalPages, totalResults, results: MovieCard[] }
```

Paginação do TMDB, 20 por página. `totalPages` é limitado a 500, o máximo acessível no TMDB; página fora de 1–500 responde `400 validation-failed` sem consultar o provedor.

### `GET /movies/now-playing`

```
?locale= &region=XX (ISO 3166-1 alfa-2; padrão pelo locale: pt-BR → BR, en-US → US)
```

O que está em cartaz na região, página 1 de `/movie/now_playing`. A maioria das estreias ainda não tem 100 votos: vem com `eligible: false`, e a UI mostra como *Fora de competição*, não esconde.

```ts
{ region: string,
  dates: { minimum: Date, maximum: Date },   // a janela de "em cartaz" do TMDB naquela região
  results: MovieCard[] }
```

### `GET /movies/trending`

```
?locale=
```

`/trending/movie/day`, página 1, na ordem do TMDB — atenção hoje, não qualidade.

```ts
{ results: MovieCard[] }
```

### `GET /movies/:id`

```
?locale=
```

Lido do `MovieRecord` (uma request ao TMDB por filme, 6 h em cache). A resposta tem a **mesma forma** para todo filme; o frontend ramifica só por `eligible`.

```ts
{ id, title, originalTitle,
  overview: string | null,               // sinopse no locale; null quando não existe — nunca o inglês no lugar
  overviewFallback: { locale: 'en-US', text } | null,   // só quando overview é null e a sinopse en-US existe
  tagline: string | null,                // só do locale pedido, sem fallback
  releaseDate: Date | null, runtime: number | null,
  originalLanguage: string,              // ISO 639-1
  originCountry: string[],               // ISO 3166-1
  posterPath, backdropPath,
  genres: Array<{ id, name }>,           // nomes no locale
  voteAverage, voteCount, popularity,
  eligible: boolean,                     // Regra 4 sobre os campos do próprio filme
  isProvisional: boolean,                // Regra 5; false quando não elegível
  score: MovieScoreSummary | null,       // null quando não elegível
  cast: Array<{ id, name, character, profilePath, order }>,   // top 10
  directors: Array<{ id, name, profilePath }> }
```

Trailer, provedores e reviews ficam em `/movies/:id/extras`. `404 movie-not-found` quando o TMDB não conhece o id.

### `GET /movies/:id/score`

Breakdown auditável, recalculado a partir dos campos do filme e da referência do dia — o mesmo número que aparece em toda lista. Sem `locale`: só números.

```ts
{ filmetriksScore,
  components: [
    { key: 'quality',    raw /* Q */, normalized /* Q/10 */, weight: 0.55, contribution,
      inputs: { voteAverage, voteCount, m, corpusMean,
                ownWeight /* v/(v+m): quanto de Q são os votos do próprio filme; o resto é o puxão para C */ } },
    { key: 'engagement', raw /* ln(1+v) */, normalized /* E */, weight: 0.25, contribution,
      inputs: { voteCount, logVoteCount } },
    { key: 'momentum',   raw /* popularity */, normalized /* M */, weight: 0.2, contribution,
      inputs: { popularity } }
  ],
  reference: ReferenceSummary,
  isProvisional: boolean,
  curves: {
    quality:    { bins: Array<{ from, to, count }>,              // histograma de notas dos elegíveis
                  markers: { raw /* R */, corpusMean /* C */, corrected /* Q */ } },
    engagement: { points: Array<{ x /* votos */, y /* E */ }>, marker: { x, y } },
    momentum:   { points: Array<{ x /* popularity */, y /* M */ }>, marker: { x, y } }
  } }
```

`contribution = 100 · weight · normalized`. Invariante: `Σ contribution === filmetriksScore`, por construção. Se não fecha, é bug.

`curves` vem pronto para desenhar: 48 pontos por curva, `x` espaçado em log — engajamento de `m` até o maior limiar com filmes (ou os votos do filme, se maior), momentum entre a menor e a maior popularidade dos nós. `y` sai das mesmas funções que calcularam o score, então o marcador do filme cai sobre a curva.

Exemplo aritmético, usado como fixture em `score.calculator.spec.ts` — não é o número ao vivo do filme (*Interstellar* mediu 91,64 em 2026-10-08):
`R = 8,7 · v = 34821 · m = 100 · C = 6,41` → `Q = (34821/34921)·8,7 + (100/34921)·6,41 = 8,693` · com `E = 0,96` e `M = 0,80`: `47,8 + 24,0 + 16,0 = 87,8`.

`404 movie-not-eligible` quando o filme não é elegível (a página mostra *Fora de competição*); `404 movie-not-found` quando o id não existe.

### `GET /movies/:id/similar`

```
?limit=int (1–20, padrão 12) &locale=
```

Regra 2, calculada ao vivo e cacheada 24 h por filme ([`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#regra-2--similaridade-entre-filmes)).

```ts
Array<{ id, title, posterPath, releaseDate,
        filmetriksScore: number | null,
        similarity: number,                  // 0–1
        sharedFeatures: { genres: string[], keywords: string[],
                          director: string | null, cast: string[] } }>
```

`404 movie-not-eligible` se o filme alvo não é elegível. Lista vazia é resposta válida: nenhuma das duas fontes de candidatos devolveu um filme elegível.

### `GET /movies/:id/extras`

```
?locale= &region=XX (padrão pelo locale)
```

Dado só de exibição — uma request ao TMDB por filme e locale, 6 h em cache. A região é aplicada sobre o cache: trocar de região não custa request.

```ts
{ trailer: { key /* YouTube */, name, language: string | null, official: boolean, publishedAt: Date | null } | null,
  watchProviders: { region, link,                      // página do TMDB para o filme na região
                    flatrate, free, ads, rent, buy: Array<{ id, name, logoPath }> } | null,
  region: string,                                      // a região a que watchProviders responde: a pedida, ou a padrão do locale
  availableRegions: Array<{ code, name }>,             // regiões com ao menos um provedor, mais a própria `region`;
                                                       // nome no locale (Intl.DisplayNames), ordenadas pelo nome (Intl.Collator)
  reviews: { locale: 'en-US' | 'pt-BR',                // idioma dos itens — difere do pedido quando não há nenhum nele
             totalResults: number,
             items: Array<{ id, author, rating: number | null, excerpt, isTruncated, createdAt, url: string | null }> } }
```

- **Trailer:** só YouTube; *Trailer* antes de *Teaser*; oficial antes de não oficial; idioma do visitante, depois inglês, depois qualquer; o mais recente. Clipes e making-of nunca entram.
- **Provedores:** dado da JustWatch repassado pelo TMDB, na ordem de prioridade do TMDB. A atribuição à JustWatch é obrigatória onde isto aparece. `null` quando nenhum provedor lista o filme na região.
- **Regiões:** `availableRegions` é o seletor de região pronto (`regionOptions`, em `apps/api/src/movies/extras.mapper.ts`): inclui sempre a região mostrada, mesmo sem provedor nela, então nunca vem vazio.
- **Reviews:** o TMDB filtra por idioma. Sem nenhuma no locale pedido, vêm as em inglês, com `reviews.locale = 'en-US'` — a UI rotula, nunca troca em silêncio. Mais recentes primeiro, no máximo 6, trecho de até 1.200 caracteres cortado em fim de palavra, marcação removida.

### `GET /movies/compare`

```
?ids=157336,27205[,…] (2 a 4 ids inteiros positivos, sem repetição) &locale=
```

Filmes lado a lado, na ordem de `ids`. Cada filme traz exatamente os mesmos campos — cada campo é uma linha da tabela — e as contribuições já calculadas para as barras empilhadas.

```ts
{ reference: ReferenceSummary,
  movies: Array<MovieCard & {
    runtime: number | null, popularity, isProvisional,
    directors: string[], genres: string[],               // nomes; gêneros no locale
    score: MovieScoreSummary | null,
    contributions: { quality, engagement, momentum } | null   // pontos: 100 · peso · normalizado
  }>,
  leaders: Record<'filmetriksScore' | 'quality' | 'engagement' | 'momentum'
                 | 'voteAverage' | 'voteCount', number[]> }   // por métrica, os ids com o maior valor
```

`leaders` marca quem lidera cada linha da tabela, para o browser não comparar número nenhum (`leadersBy`, em `apps/api/src/movies/compare-leaders.ts`): empate divide a liderança; filme sem valor — sem score, por não ser elegível — não concorre nas linhas de score; com menos de dois valores na linha, a lista vem vazia, porque não há liderança a marcar. `quality`, `engagement` e `momentum` comparam `qualityScore`, `engagementPct` e `momentumPct`.

Filme não elegível entra com `eligible: false`, `score` e `contributions` `null` — a coluna mostra *Fora de competição*, não erro. Id inexistente derruba a requisição com `404 movie-not-found`. Só filmes nesta iteração: comparação de pessoas foi adiada ([`08-ROADMAP.md`](08-ROADMAP.md)).

---

## Recomendações

### `POST /recommendations`

```
?locale=
```

```ts
// corpo
{ movieIds: number[] }   // 3 a 5 ids, sem repetição, todos elegíveis
```

- Menos de 3, mais de 5, ou repetição → `400 validation-failed` (erro estrutural, mesmo caminho do `ZodValidationPipe` de qualquer rota).
- Algum id não elegível ou inexistente → `422 invalid-recommendation-input`; o `detail` lista quais.
- TMDB fora ao ler as escolhas → `503 tmdb-unavailable`, não 422. `MovieRecordsService.getSome` descarta só o id que o TMDB respondeu como inexistente (`movie-not-found`) e repassa qualquer outra falha — uma queda do TMDB não se disfarça de "escolha inválida".

```ts
// resposta
Array<{ id, title, posterPath, releaseDate, filmetriksScore: number | null,
        matchPercent: number,
        reasons: string[],        // no máximo 4, já no locale — nunca rederivado no cliente
        becauseOf: number[] }>    // ids das escolhas que puxaram este filme, a mais forte primeiro
```

Lista vazia é resposta válida, não erro — acontece quando nenhum vizinho das escolhas escapa do próprio conjunto escolhido.

`POST` porque a entrada é uma lista, não um recurso. Sem efeito colateral, sem persistência. Algoritmo na [Regra 3](02-REGRAS-DE-NEGOCIO.md#regra-3--recomendações), implementado como função pura em `apps/api/src/recommendations/recommendation.aggregator.ts`; o service só faz I/O — confere as escolhas, lê os similares de cada uma (cache de 24 h) e resolve os campos de exibição no locale.

---

## Pessoas

### `GET /people/search`

```
?q=string (min 2 após trim) &page=int (1–500, padrão 1) &locale=
```

Passthrough de `/search/person`, sem resultados adultos. `totalPages` é limitado a 500; página fora de 1–500 responde `400 validation-failed` sem consultar o provedor.

```ts
{ page, totalPages, totalResults,
  results: Array<{ id, name, profilePath, knownForDepartment: string | null,
                   knownFor: string[] }> }   // até 3 títulos de filme (TV fora de escopo)
```

### `GET /people/:id`

```
?locale=
```

Uma request ao TMDB (`/person/{id}?append_to_response=movie_credits,translations`) traz a pessoa, a filmografia inteira e as biografias traduzidas; estatísticas, timeline e o score de cada crédito são calculados a partir dela. Rota única para ator e diretor ([ADR 0006](adr/0006-pagina-unica-para-pessoas.md)).

```ts
{ id, name, profilePath, knownForDepartment: string | null,
  biography: string | null,                                  // só a do locale pedido; null quando não existe
  biographyFallback: { locale: 'en-US', text } | null,       // só quando biography é null e a biografia en-US existe
  birthday: Date | null, deathday: Date | null, placeOfBirth: string | null,
  stats: {
    asCast:     RoleStats | null,
    asDirector: RoleStats | null,
    topGenres:  Array<{ id, name, count, averageRating }>,   // até 5, mais frequente primeiro
    activeYears: { from, to } | null
  },
  timeline: Array<{ id, title, year, voteAverage, voteCount, posterPath,
                    role: 'CAST' | 'DIRECTOR',
                    character: string,                       // vazio para DIRECTOR ou quando o TMDB não tem
                    filmetriksScore: number | null }>,       // dos campos do próprio crédito; null se não elegível
  careerPoints: Array<{ id, title, year, voteAverage, voteCount, role }> }

RoleStats = { movieCount, averageRating: number | null, bestMovie: { id, title, voteAverage } | null }
```

- `biographyFallback` segue a regra da sinopse ([`07-I18N.md`](07-I18N.md)): a biografia em inglês, tirada de `translations` (`en`/`US`), vai à parte e rotulada — nunca no lugar de `biography`. Em `en-US`, sempre `null`.
- `asCast` e `asDirector` são independentemente nullable — quem nunca dirigiu tem `asDirector: null`, e a UI omite a seção.
- `averageRating` é média simples de `vote_average` dos créditos com `vote_count ≥ 50`; abaixo de 3 desses, `null` em vez de um número sem significado. `bestMovie` sai dos mesmos créditos.
- `topGenres` conta cada filme uma vez, mesmo com crédito de elenco e de direção; `averageRating` do gênero é a média de todos os créditos dele, sem piso de votos.
- `timeline` é cronológica; crédito sem data de lançamento fica de fora.
- `careerPoints` é o gráfico de carreira pronto: os itens da timeline com `voteCount ≥ 50`, `x = year`, `y = voteAverage`.

`404 person-not-found` quando o TMDB não conhece o id.

---

## Analytics

Duas origens, que nunca dividem o mesmo gráfico:

| `source` | Escala | Rótulo na UI |
|---|---|---|
| `tmdb-global` | todo o catálogo do TMDB | *"Todo o TMDB"* |
| `tmdb-eligible` | só os filmes elegíveis ao score (Regra 4) | *"Filmes com 100+ votos no TMDB"* |

Os rótulos são as mensagens `common.sourceGlobal` e `common.sourceEligible` ([`07-I18N.md`](07-I18N.md)).

Toda contagem passa pelo `DiscoverCounter`, exata além do teto de 20.001 do TMDB ([`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md)).

### `GET /analytics/overview`

```
?locale=
```

A home.

```ts
{ reference: ReferenceSummary,
  selection: { poolSize: number, movies: MovieCard[] },     // Seleção oficial
  trending: MovieCard[],                                     // Em alta hoje
  topGenres: Array<{ id, name, movieCount, wellRatedShare }>,
  ratingHistogram: Array<{ from, to, count }> }              // a curva da home
```

- **`selection`:** o top 10 pelo nosso score num pool de candidatos — `/movie/top_rated` páginas 1–5 mais os elegíveis mais votados, páginas 1–3, sem repetição. `poolSize` é quantos do pool são elegíveis (145 em 2026-10-08), para a UI dizer sobre o que o ranking é. Não é o ranking do conjunto elegível inteiro: sem banco, esse ranking não existe ([ADR 0008](adr/0008-somente-api-sem-banco.md)).
- **`trending`:** `/trending/movie/day`, na ordem do TMDB, com score onde o filme é elegível.
- **`topGenres`:** os 5 gêneros com mais elegíveis, com a fatia de nota ≥ 7 (`tmdb-eligible`).
- **`ratingHistogram`:** o histograma de notas da referência do dia; `C` está em `reference.meanVoteAverage`.

### `GET /analytics/genres`

```
?fromYear=int &toYear=int (1870–2100) &language=xx (ISO 639-1) &locale=
```

Por gênero, quantos elegíveis existem e quantos têm `vote_average ≥ 7` (`WELL_RATED_THRESHOLD`). Substitui a antiga "nota média por gênero": o TMDB conta, não faz média — uma contagem exata no lugar de uma média que precisaria das linhas.

```ts
{ source: 'tmdb-eligible',
  scope: { movieCount, filters: { fromYear: number | null, toYear: number | null, language: string | null } },
  genres: Array<{ id, name, movieCount, wellRatedCount,
                  wellRatedShare: number | null }> }   // null abaixo de 10 filmes — amostra pequena demais
```

Ordenado por `wellRatedShare` decrescente, `null` no fim, empate pelo maior `movieCount`. Gênero sem nenhum filme no escopo não aparece. `toYear < fromYear` → `400 validation-failed`. Custo: ~40 contagens por combinação de filtros, cacheadas 24 h.

### `GET /analytics/languages`

```
?locale=
```

A lista de idiomas do TMDB para o filtro de `/analytics/genres`, nomeada (`Intl.DisplayNames`, no Node) e ordenada (`Intl.Collator`) no locale. Só códigos ISO 639-1 de duas letras que o runtime sabe nomear; sem `xx`. O nome começa com maiúscula nos dois locales — o `Intl` devolve nome de idioma em minúscula em pt-BR (*japonês*), e a API corrige para *Japonês* (`displayName`, em `apps/api/src/analytics/analytics.service.ts`).

```ts
{ languages: Array<{ code, name }> }
```

### `GET /analytics/releases-per-year`

```
?fromYear=int (padrão 1950) &toYear=int (padrão o ano corrente) — ambos 1870–2100
```

Contagem real de filmes do TMDB por ano de lançamento, e as décadas já somadas.

```ts
{ source: 'tmdb-global',
  years:   Array<{ year, movieCount, partial }>,     // partial: o ano corrente, ainda acumulando
  decades: Array<{ decade, movieCount, partial }> }  // partial: cortada pela janela ou ainda em curso
```

`toYear < fromYear` → `400 validation-failed`. A janela padrão é aquecida no boot e todo dia às 08:45 somente com `TMDB_WARMUP_ENABLED=true`; caso contrário, a própria leitura calcula e cacheia a série. Medido em 2026-10-08: 2023 = 49.708 · 2024 = 54.089 · 2025 = 54.905 · 2026 (parcial) = 38.815 · década de 2010 = 267.435.

### `GET /analytics/countries`

```
?locale= &limit=int (1–300, opcional — sem ele, todos os países)
```

Contagem global para cada uma das 251 regiões de `/configuration/countries` do TMDB, com nome no locale e a faixa de cor já calculada. `/analytics` pede `limit=12` (o ranking de países com mais filmes); `/map` pede todos.

```ts
{ source: 'tmdb-global',
  scale: { thresholds: [10, 100, 1000, 10000, 100000] },   // limite inferior das faixas 1..5
  countries: Array<{ code, name,
                     movieCount,
                     datedOnly: boolean,     // contada por fatias de data: filmes sem data ficam de fora
                     bucket: number }> }     // 0–5: quantos limiares a contagem alcança (0 = menos de 10)
```

Os países vêm por `movieCount` decrescente — o ranking de `/analytics` e a tabela do mapa leem nesta ordem; empate fica em ordem de código ISO. `limit` corta depois de ordenar. O nome começa com maiúscula nos dois locales, pela mesma `displayName` dos idiomas (vale também para `name` em `/analytics/countries/:code`). Medido em 2026-10-08: EUA = 414.404 · França = 68.348 · Reino Unido = 54.676 · Japão = 51.807 · Brasil = 28.006. `movieCount: 0` é zero real; país que o mapa desenha e que não está na resposta é "sem dado".

### `GET /analytics/countries/:code`

```
:code = ISO 3166-1 alfa-2 (maiúscula ou minúscula) · ?locale=
```

O painel do mapa: o país visto pelas duas escalas, em blocos rotulados separadamente.

```ts
{ code, name,
  global:   { source: 'tmdb-global', movieCount, datedOnly },
  eligible: { source: 'tmdb-eligible', movieCount, wellRatedCount,
              wellRatedShare: number | null,          // null abaixo de 10 filmes
              topRated: MovieCard[] } }               // top 10 pelo nosso score entre os 40 elegíveis mais bem avaliados do país
```

---

## `GET /genres`

```
?locale=
```

Lista de gêneros do TMDB no locale.

```ts
Array<{ id, name }>
```

---

## `GET /health`

```ts
{ status: 'ok' | 'degraded',
  tmdb: 'up' | 'down' | 'unknown',                         // resultado observado na última chamada de dado
  reference: { computedAt: Date, movieCount } | null }     // null até a primeira referência ficar pronta
```

Diagnóstico passivo: nenhuma chamada ao TMDB nem cálculo de referência. `unknown` indica que ainda não houve leitura de dado; falta de credencial, falha de rede ou de autenticação indica `down`; resposta válida ou 404 de um ID inexistente indica `up`. O estado descreve a última leitura observada, sem prometer disponibilidade em tempo real. `status: 'degraded'` quando o estado é `down` ou `unknown`; o HTTP é sempre 200 e `Cache-Control: no-store`.

## `GET /health/live`

Retorna HTTP 200, `{ status: 'ok' }` e `Cache-Control: no-store` quando o processo consegue atender HTTP. É usado pelo healthcheck Docker, sem depender do TMDB nem da referência. A disponibilidade dos dados continua sendo verificada pelas rotas de negócio e pelo diagnóstico acima.

---

## Erros — RFC 7807

`Content-Type: application/problem+json`; `instance` é a URL da requisição.

```json
{ "type": "https://filmetriks.dev/errors/movie-not-eligible",
  "title": "Movie not eligible for a Filmetriks Score",
  "status": 404,
  "detail": "Movie 12345 exists on TMDB but is not eligible for a Filmetriks Score (needs at least 100 votes and a release date).",
  "instance": "/movies/12345/score" }
```

| `type` | Status | Quando |
|---|---|---|
| `movie-not-found` | 404 | o TMDB respondeu 404 para o id do filme |
| `movie-not-eligible` | 404 | o filme existe mas não passa na Regra 4 — só em `/score` e `/similar` |
| `person-not-found` | 404 | o TMDB respondeu 404 para o id da pessoa |
| `invalid-recommendation-input` | 422 | alguma escolha não elegível ou inexistente; o `detail` lista os ids |
| `tmdb-unavailable` | 503 | TMDB fora, timeout, `429`/`5xx` depois das 5 tentativas, ou chave não configurada; também quando ainda não existe referência do dia (boot com o TMDB fora ou sem chave) e a rota precisa dela para pontuar |
| `validation-failed` | 400 | falha de schema Zod em query, parâmetro ou corpo, ou `toYear < fromYear`; `errors[]` traz campo e motivo |
| `request-failed` | 400 | exceção própria do Nest — ex.: `:id` não numérico (`ParseIntPipe`) |
| `not-found` | 404 | rota inexistente |
| `internal-error` | 500 | qualquer outra coisa — nunca com stack trace |

`movie-not-found` e `movie-not-eligible` são distintos de propósito: o segundo é um estado legítimo do produto — *Fora de competição* — que a UI trata com explicação, não com tela de erro.

---

## Convenções

- **Cache-Control** em toda rota GET de dado, `public, max-age` coerente com o TTL do servidor e nunca maior que ele. `/health` e `POST /recommendations` não têm.
- **Pronto para renderizar.** Ordenação, soma, faixa, filtro por limiar, interpolação e nome localizado acontecem aqui, não no browser.
- **Paginação** só em `/movies/search` e `/people/search` (herdada do TMDB, 20 por página). O resto tem tamanho limitado por natureza.
- **Datas** em ISO 8601 UTC. `releaseDate` é uma data à meia-noite UTC — formatar com `timeZone: 'UTC'`, senão o fuso do servidor ou do visitante desloca o dia.
- **Números** crus, sem formatação. Formatar número e data no locale é do frontend.
- **`referenceComputedAt`** em todo resumo de score, e `reference` onde as constantes aparecem, para a UI poder dizer contra qual referência o número foi medido.
- **Sem versionamento de URL** (`/v1/`). Consumidor único, monorepo, contrato tipado — versionar seria cerimônia.

### O que mudou com o ADR 0008

| Antes | Agora |
|---|---|
| `GET /movies/:id/history` | removida — não há onde guardar série temporal |
| `indexed` | `eligible` |
| `corpusStatsId` | `referenceComputedAt` |
| `corpusStats` | `reference` |
| `MovieDetail.trailerKey` | removido — o trailer está em `/movies/:id/extras` |
| `movie-not-indexed` | `movie-not-eligible` |
| `source: "corpus"` | `source: "tmdb-eligible"` |
| `/analytics/genres`: `averageRating`, `averageScore` | `wellRatedCount`, `wellRatedShare` |
| `/analytics/overview`: `corpus`, `topRated` | `reference`, `selection` |
