# 03 — Modelo de dados: não há banco

Desde o [ADR 0008](adr/0008-somente-api-sem-banco.md), nada é persistido. Não há schema, tabela, migration nem arquivo de dados. Este documento descreve as duas formas com que a API trabalha em memória — `MovieRecord` e `Reference` —, o que fica em cache e por quanto tempo, e o que deliberadamente não existe.

Fonte de verdade executável: as interfaces em [`apps/api/src/movies/movie-record.ts`](../apps/api/src/movies/movie-record.ts) e [`apps/api/src/reference/reference.math.ts`](../apps/api/src/reference/reference.math.ts). Este documento e elas não podem divergir.

Princípio: **o cache existe para respeitar o rate limit do TMDB, não para guardar dado.** Ele é limitado (padrão 1.000 entradas, EC2 500, teto configurável 5.000), tem TTL curto e nunca guarda o payload cru — não tem como crescer até virar uma cópia do catálogo.

---

## MovieRecord

Tudo que o app lê sobre um filme, reduzido de **uma** request ao TMDB a poucos KB:

```
GET /movie/{id}?language=en-US&append_to_response=credits,keywords,translations
```

O payload cru chega a ~177 KB (*Interstellar*); o que fica em cache é o registro compacto. Uma única request, independente de idioma: os textos dos dois locales viajam em `text`, e os nomes de gênero são resolvidos na leitura — o mesmo registro serve `en-US` e `pt-BR`.

`id` é o id do TMDB. Não há id próprio: o TMDB é a chave natural, e um id próprio criaria uma tradução sem ganho.

| Campo | Tipo | Origem | Nota |
|---|---|---|---|
| `id` | `number` | TMDB | |
| `title` | `string` | TMDB (`en-US`) | título canônico; o título exibido segue a regra de [`07-I18N.md`](07-I18N.md) |
| `originalTitle` | `string` | TMDB | no idioma original |
| `originalLanguage` | `string` | TMDB | ISO 639-1 |
| `originCountry` | `string[]` | TMDB | ISO 3166-1; array porque coprodução é comum |
| `releaseDate` | `Date \| null` | TMDB | `""` do TMDB vira `null`; obrigatório para a Regra 4 |
| `runtime` | `number \| null` | TMDB | minutos |
| `posterPath`, `backdropPath` | `string \| null` | TMDB | caminho relativo; o host é o CDN |
| `voteAverage` | `number` | TMDB | `R` da Regra 1 |
| `voteCount` | `number` | TMDB | `v` da Regra 1 |
| `popularity` | `number` | TMDB | entrada do Momentum |
| `adult`, `video` | `boolean` | TMDB | Regra 4 |
| `genreIds` | `number[]` | TMDB | nomes no locale vêm do `GenresService` na leitura |
| `text` | `{ 'en-US', 'pt-BR' }` → `{ title, overview, tagline }` | TMDB | `en-US` são os campos base da resposta; `pt-BR` é a tradução `pt`/`BR` de `translations`. Texto vazio vira `null` |
| `cast` | `{ id, name, character, profilePath, order }[]` | TMDB | `order < 10`, ordenado; a similaridade usa `order < 5` |
| `directors` | `{ id, name, profilePath }[]` | TMDB | crew com `job === "Director"` |
| `keywords` | `{ id, name }[]` | TMDB | sem tradução no TMDB |
| `companies` | `{ id, name }[]` | TMDB | produtoras |

Lido por: página do filme, score, similaridade (alvo e candidatos), recomendações, comparação. Funções puras sobre ele em `movie-record.ts`: `toMovieRecord`, `localizedTitle`, `localizedOverview`, `topCast`.

Não guardamos elenco além do top 10, crew além dos diretores, nem nada que só serve para exibir uma vez — trailer, provedores e reviews têm cache próprio (`extras`, abaixo).

---

## Reference

A referência estatística do dia, contra a qual todo score é medido. Construção e validação em [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#referência-estatística).

| Campo | Tipo | Nota |
|---|---|---|
| `computedAt` | `Date` | quando foi calculada |
| `movieCount` | `number` | `N` — elegíveis pela Regra 4 naquele dia |
| `meanVoteAverage` | `number` | `C`, média do histograma |
| `m` | `number` | 100 (`ELIGIBILITY_MIN_VOTE_COUNT`) |
| `voteCountKnots` | `{ threshold, atLeast }[]` | `count(vote_count ≥ threshold)`; limiar crescente, contagem não crescente |
| `popularityKnots` | `{ rank, popularity }[]` | posição 1 = mais popular; popularidade não crescente |
| `ratingBins` | `{ from, to, count }[]` | elegíveis com `from ≤ vote_average < to` |

Fica no `ReferenceService`, não no LRU: um objeto pequeno, do qual todo score depende, que não pode ser despejado. Calculada e renovada sob demanda, com validade de 24 h; boot e job 08:30 UTC aquecem com `TMDB_REFERENCE_WARMUP_ENABLED=true` ou `TMDB_WARMUP_ENABLED=true`. Se a renovação falha, a última continua servindo; se ainda não existe nenhuma e o TMDB falha, `get()` responde `503 tmdb-unavailable` em vez de deixar escapar um 500; `peek()` (usado pelo `/health`) nunca dispara cálculo.

A face pública é o `ReferenceSummary` — `{ computedAt, movieCount, meanVoteAverage, m, weights }`, onde `weights` são os pesos do score (`SCORE_WEIGHTS`), para a tela escrever a fórmula sem redigitá-los —, e cada score carrega `referenceComputedAt`.

---

## Cache — o que fica em memória e por quanto tempo

`CacheModule` do NestJS sobre Keyv, com store `BoundedLruStore` (`apps/api/src/common/bounded-lru-store.ts`): padrão 1.000 entradas, configurável por `CACHE_MAX_ENTRIES` até 5.000 (EC2: 500), despejo do menos usado recentemente, valores guardados como objetos — serialização desligada, senão o Keyv transformaria `Date` em string. O limite é de entradas, não uma garantia de bytes: os limites de container e heap também são necessários.

| Chave | Conteúdo | TTL |
|---|---|---|
| `movie-record:{id}` | `MovieRecord` | 6 h |
| `similar:{id}` | vizinhos pontuados (até 30), sem idioma — gêneros por id | 24 h |
| `extras:{locale}:{id}` | vídeos, provedores de todas as regiões, reviews (com o fallback em inglês já resolvido); região escolhida e nomes de região aplicados na leitura | 6 h |
| `search:{locale}:{page}:{q}` | resposta do `/search/movie` | 5 min |
| `now-playing:{locale}:{region}` | resposta do `/movie/now_playing` | 6 h |
| `trending:day:{locale}` | resposta do `/trending/movie/day` (lida por `/movies/trending` e pela home) | 1 h |
| `genres:{locale}` | lista de gêneros | 24 h |
| `people-search:{locale}:{page}:{q}` | busca de pessoas, já mapeada | 5 min |
| `person:{locale}:{id}` | `PersonDetail` pronto, com o `biographyFallback` já resolvido | 1 h |
| `analytics:selection:{locale}` | *Seleção oficial* (`poolSize` + top 10) | 24 h |
| `analytics:genre-counts:{fromYear}:{toYear}:{language}` | contagens por gênero, sem idioma | 24 h |
| `analytics:releases-per-year:{fromYear}:{toYear}` | anos e décadas | 24 h; a janela padrão é aquecida |
| `analytics:countries` | contagem, `datedOnly` e faixa de cada país, sem nome — nome, ordem por contagem e `limit` aplicados na leitura | 24 h; aquecida |
| `analytics:country-count:{code}` | contagem global de um país | 24 h |
| `analytics:country-eligible:{code}` | elegíveis e bem avaliados de um país | 24 h |
| `analytics:country-top:{locale}:{code}` | 2 páginas do `/discover` do país | 24 h |
| `tmdb:configuration:languages` | lista de idiomas do TMDB | 7 dias |
| `tmdb:configuration:countries` | lista de regiões do TMDB | 7 dias |

Nomes de país, região e idioma não ficam em cache: são resolvidos a cada resposta no locale pedido.

Restart perde tudo. Referência e séries são reconstruídas sob demanda; a EC2 aquece somente a referência com `TMDB_REFERENCE_WARMUP_ENABLED=true`. O aquecimento completo exige `TMDB_WARMUP_ENABLED=true`; ambos ficam desligados no padrão local.

---

## O que deliberadamente não existe

| Ausente | Motivo |
|---|---|
| Banco, ORM, migrations | [ADR 0008](adr/0008-somente-api-sem-banco.md). |
| Snapshot, série temporal | O TMDB não guarda histórico e não há onde guardar. Consequência: sem histórico de momentum. |
| `CorpusStats`, percentis gravados | Substituídos pela referência diária, reconstruída de contagens. |
| Tabela de similaridade | Calculada ao vivo, 24 h em cache por filme. |
| Payload cru do TMDB em cache | Até ~177 KB por filme; o registro compacto basta. |
| `User`, contas, avaliações do usuário | Não há autenticação. [ADR 0003](adr/0003-sem-autenticacao.md) |
| `Country`, `Language` | O nome sai de `Intl.DisplayNames`; uma tabela seria cópia de dado que o runtime já tem. |
| Séries de TV | Fora de escopo. |
| Coleções (franquias) | Não entram em nenhum cálculo. Adicionar quando houver feature que use. |
