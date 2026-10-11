# 01 — Arquitetura

Somente API: não há banco de dados ([ADR 0008](adr/0008-somente-api-sem-banco.md)). A API própria lê o TMDB ao vivo, mede cada filme contra uma referência estatística recalculada todo dia e entrega ao frontend dado pronto para renderizar.

## Diagrama

```
  api.themoviedb.org (TMDB API v3)                image.tmdb.org (CDN público)
  limite documentado: ~40 req/s                            │
             │                                             │
             ▼                                             │
  ┌──────────────────────────────────────────┐             │
  │ NestJS API  :3001                        │             │
  │                                          │             │
  │ TmdbClientService   único cliente:       │             │
  │                     p-limit 10 · 20 req/s│             │
  │                     retry · timeout · Zod│             │
  │ DiscoverCounter     contagem exata além  │             │
  │                     do teto de 20.001    │             │
  │ ReferenceService    referência do dia:   │             │
  │                     N, C, curvas E e M   │             │
  │                     (~110 req, 08:30 UTC)│             │
  │ regras puras        score · similaridade │             │
  │                     recomendação         │             │
  │ cache in-memory     LRU, 1.000 padrão    │             │
  └────────────────────┬─────────────────────┘             │
                       │ JSON pronto para renderizar       │
                       │ (contratos Zod de packages/shared)│
                       ▼                                   │
  ┌──────────────────────────────────────────┐             │
  │ Next.js 16  :3000                        │◄────────────┘
  │ App Router · [locale] · next-intl        │   next/image
  │ só renderiza                             │   (única exceção)
  └──────────────────────────────────────────┘
```

## Regra dura: o frontend nunca chama o TMDB

Toda leitura de dado passa pela API própria. Isso não é preferência de estilo — é o que faz o projeto existir:

- a chave do TMDB não vaza para o cliente;
- o rate limit é controlado num único ponto, não multiplicado por visitante;
- as métricas próprias (score, percentil, similaridade) só existem no servidor;
- o cache tem um dono.

**Única exceção:** imagens. `image.tmdb.org` é CDN público, sem credencial. O frontend consome direto via `next/image` com `remotePatterns` configurado. Passar imagem pelo backend seria proxy inútil consumindo banda do servidor.

## Regra dura: o frontend só consome — a API entrega pronto

O frontend não agrega, não calcula, não ordena dado. Sem banco, a API é o único lugar onde o dado ganha forma; um número calculado em dois lugares acaba com dois valores. E o que o browser recebe já foi validado pelo mesmo schema Zod que tipa a tela.

| A API entrega | Em vez de o browser |
|---|---|
| `curves` da página de score: pontos `x/y` e marcadores | interpolar a referência |
| `decades` com `partial` | somar anos |
| `bucket` de cada país e `scale.thresholds` | escolher a faixa de cor do mapa |
| nomes de país e idioma no locale, já ordenados | rodar `Intl.DisplayNames` e ordenar |
| `careerPoints` (créditos com ≥ 50 votos) | filtrar a filmografia |
| `contributions` por filme no comparativo | multiplicar peso × normalizado |
| `leaders` do comparativo: os ids que lideram cada métrica | comparar os números da linha |
| `weights` em todo `reference` | redigitar os pesos da fórmula na tela |
| países já por contagem decrescente, cortados por `limit` | ordenar e cortar o ranking |
| `availableRegions` nomeadas e ordenadas no locale | montar o seletor de região |
| `wellRatedShare`, `null` abaixo de 10 filmes | dividir e decidir o que é amostra pequena |
| `overviewFallback` e `biographyFallback` rotulados | escolher o idioma da sinopse e da biografia |
| `eligible` e `filmetriksScore: null` | aplicar a Regra 4 |

O frontend **formata** (número, data, duração, com `Intl`) e **diagrama**. Formatar não é calcular: muda a grafia, não o valor.

## Sem banco: de onde vem cada leitura

| Leitura | Origem no TMDB | Cálculo próprio | Cache |
|---|---|---|---|
| Filme (qualquer um, elegível ou não) | `/movie/{id}?language=en-US&append_to_response=credits,keywords,translations` → `MovieRecord` | elegibilidade, score, título e sinopse no locale | registro 6 h |
| Score detalhado | o registro + a referência do dia | breakdown e curvas | registro 6 h · referência 24 h |
| Similares | `/movie/{id}/recommendations` + `/discover` pelas keywords | Regra 2 sobre até 30 candidatos | 24 h por filme |
| Recomendações | os similares de cada escolha | Regra 3 (agregador puro) | via similares |
| Busca · em cartaz · em alta | `/search/movie` · `/movie/now_playing` · `/trending/movie/day` | score de cada item com os campos da própria lista | 5 min · 6 h · 1 h |
| Trailer · onde assistir · reviews | `/movie/{id}?append_to_response=videos,watch/providers,reviews` | escolha do trailer, região, recorte das reviews | 6 h por filme e locale |
| Pessoa | `/person/{id}?append_to_response=movie_credits,translations` | estatísticas de carreira, score de cada crédito, fallback da biografia em inglês | 1 h |
| Contagens por ano, país e gênero | `total_results` do `/discover`, via `DiscoverCounter` | décadas, faixas do mapa, fatia com nota ≥ 7 | 24 h; séries globais aquecidas |
| Referência estatística | ~110 contagens e páginas ordenadas do `/discover` | `N`, `C`, curvas de `E` e `M` | em memória, renovada todo dia |

TTL por chave em [`03-MODELO-DE-DADOS.md`](03-MODELO-DE-DADOS.md); custo em requests e jobs em [`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md).

### O que existe por causa da referência

O [ADR 0001](adr/0001-postgres-substrato-nao-espelho.md) listava percentil e prior bayesiano como coisas que "só existem com banco". Elas precisam da **distribuição** dos filmes elegíveis, não das linhas — e o `/discover` responde contagens exatas. A referência ([Regra 1](02-REGRAS-DE-NEGOCIO.md#referência-estatística)) é o que permite:

- `C`, o prior do componente de qualidade;
- `E` e `M` de qualquer filme, inclusive de um item de lista que nunca foi aberto — todo item de lista do TMDB traz os campos que o score usa;
- as curvas da página de score e a distribuição de notas da home.

### O que é impossível sem armazenamento

| Impossível | Por quê |
|---|---|
| Histórico de momentum, "subindo esta semana" | O TMDB não guarda série temporal e não há onde guardar. |
| Ranking global ("#7 de 23.468") | Exige o score de todos os elegíveis de uma vez. A *Seleção oficial* é o top 10 num pool de candidatos. |
| Percentil exato | `E` e `M` são interpolados entre nós de contagem exata — erro medido em [02](02-REGRAS-DE-NEGOCIO.md#referência-estatística). |
| Candidatos fora das listas do TMDB | A similaridade compara só o que as duas listas propõem. |
| Agregação arbitrária (média por gênero × ano × idioma) | O TMDB conta, não faz média; as análises usam contagens exatas. |

## Regras puras

As funções de cálculo não fazem I/O nem leem o relógio por conta própria (`now` é injetável):

```
intelligence/
├── constants.ts                        espelhado em 02
├── score/score.calculator.ts           (ScoreInput, ScoreContext) → breakdown; isEligible (Regra 4)
└── similarity/similarity.calculator.ts (features A, features B) → score + sharedFeatures
reference/
├── reference.math.ts                   nós de contagem → E, M; histograma → C
├── reference.service.ts                I/O: ~110 requests, renovação diária
└── scoring.ts                          referência + campos do TMDB → card, resumo, curvas
recommendations/recommendation.aggregator.ts   Regra 3
people/career-stats.calculator.ts              estatísticas de carreira
analytics/global-series.ts                     décadas e faixas do mapa
movies/movie-record.ts · extras.mapper.ts      registro compacto, título/sinopse, trailer, provedores, regiões
movies/compare-leaders.ts                      líder de cada métrica no comparativo
```

Pureza importa por dois motivos: testar a regra de negócio com casos fixos, sem rede; e garantir que o número exibido é reproduzível a partir dos valores mostrados.

## Cálculo por leitura

Nada é precomputado nem gravado. Score e similaridade são calculados quando alguém pede, a partir de insumos em cache — o registro do filme (6 h) e a referência do dia. Todo score carrega `referenceComputedAt`: mesmos campos do filme e mesma referência dão o mesmo número.

A similaridade é o cálculo mais caro: 2 listas do TMDB e até 30 registros. Por isso o resultado inteiro fica 24 h em cache por filme, e as recomendações reaproveitam esse resultado para cada escolha.

## Cache

Três camadas, nenhuma delas Redis ([ADR 0002](adr/0002-sem-redis-no-mvp.md)):

1. **`CacheModule` do NestJS**, in-memory, sobre um Keyv com store próprio — `BoundedLruStore`, padrão 1.000 entradas, EC2 500, teto configurável 5.000, despejo do menos usado recentemente, serialização desligada (o Keyv serializa em JSON por padrão e transformaria `Date` em string).
2. **`Cache-Control`** em toda rota GET de dado (todas menos `/health`), com `max-age` nunca maior que o TTL do servidor.
3. **`revalidate`** do Next nas leituras server-side, espelhando o TTL da rota.

A referência estatística não mora no LRU: fica no `ReferenceService`, porque todo score depende dela e ela nunca pode ser despejada.

Invalidação: só por TTL. Os dois jobs diários sobrescrevem as chaves que aquecem. O teto de 5.000 entradas garante que o cache nunca vire uma cópia do catálogo — ele existe para respeitar o rate limit do TMDB, não para acumular dado.

## Contratos compartilhados

`packages/shared` exporta os schemas Zod e os tipos derivados. A API valida a entrada com eles (`ZodValidationPipe`) e tipa a saída; a web valida cada resposta com o mesmo schema antes de renderizar. Uma única fonte de verdade: divergência de contrato vira erro de compilação ou de validação, não tela quebrada.

Erros seguem RFC 7807:

```json
{ "type": "https://filmetriks.dev/errors/movie-not-found",
  "title": "Movie not found",
  "status": 404,
  "detail": "No movie with TMDB id 999999999.",
  "instance": "/movies/999999999" }
```

## Deploy

`docker compose up` sobe dois serviços: `api` (healthcheck em `/health/live`) e `web` (sobe depois que a `api` responde). Nenhum healthcheck consulta dado externo nem renderiza SSR. Sem banco, sem worker, sem fila.

Os dois jobs são `@Cron` dentro do processo da API, com `timeZone: 'UTC'` declarado: referência às 08:30 UTC e séries globais às 08:45 UTC. O aquecimento completo exige `TMDB_WARMUP_ENABLED=true`. `TMDB_REFERENCE_WARMUP_ENABLED=true` habilita somente a referência no boot (após abrir HTTP) e às 08:30 UTC, como na EC2 compartilhada; as séries seguem sob demanda. Detalhes em [`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md).
