# 05 — Consumo da API do TMDB

> O nome do arquivo ficou da era com banco, quando este documento descrevia a sincronização. Desde o [ADR 0008](adr/0008-somente-api-sem-banco.md) não há sincronização: o TMDB é lido ao vivo, sempre pela API própria. Aqui estão as condições de uso, os fatos da API que condicionam o desenho, o cliente, o orçamento de requests e os dois jobs agendados.

---

## Atribuição — obrigatória e permanente

O TMDB é gratuito para uso não-comercial **sob condição de atribuição**. Texto exato, no rodapé da aplicação e no README:

> This product uses the TMDB API but is not endorsed or certified by TMDB.

Mais: usar o logo oficial sem modificar cor, proporção ou rotação · referir-se à empresa apenas como "TMDB" ou "The Movie Database" · link para `https://www.themoviedb.org`.

**"Onde assistir" é dado da JustWatch**, repassado pelo TMDB (`watch/providers`). Usar esse dado exige atribuí-lo à JustWatch onde ele aparece ([documentação do TMDB](https://developer.themoviedb.org/reference/movie-watch-providers)).

Remover qualquer uma das duas atribuições viola os termos. Não é negociável.

---

## Fatos do TMDB que condicionam o desenho

Cada um verificado contra a API real ou a documentação oficial, e cada um determina uma decisão:

| Fato | Consequência |
|---|---|
| Rate limit documentado como *"around 40 requests per second"* ([developer.themoviedb.org/docs/rate-limiting](https://developer.themoviedb.org/docs/rate-limiting)) | Teto próprio de 20 req/s, com até 10 em voo — metade do limite, sem risco de bloqueio. A versão anterior deste documento dizia "40–50 por IP"; corrigido para o texto da documentação. |
| **`total_results` do `/discover/movie` trava em 20.001** para qualquer consulta com mais de 20.000 filmes | Acima disso o número é um piso. Toda contagem passa pelo `DiscoverCounter` (abaixo). |
| `/discover/movie` tem teto de 500 páginas (10.000 resultados) por consulta | Enumerar o conjunto elegível é impossível. A referência lê páginas ordenadas pelas duas pontas e interpola o meio ([`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#referência-estatística)). |
| `/discover/movie` filtra exatamente por `vote_count.gte`, `vote_average.gte`, `primary_release_date`, `with_origin_country`, `with_genres`, `with_original_language`, e devolve a contagem em `total_results` | Referência e análises são contagens: uma request por número, sem baixar filme nenhum. |
| A ordem de `sort_by=popularity` não é perfeitamente monótona — a página 1 de 2026-10-08 listou 927,2 antes de 957,9 | Os nós de popularidade são normalizados antes de usar. |
| Todo item de lista (`/search`, `/discover`, `/trending`, `/now_playing`, `/recommendations`, créditos de pessoa) traz `vote_average`, `vote_count`, `popularity`, `release_date`, `adult` e `video` | Score de qualquer item de lista com zero request extra. |
| `/movie/{id}/similar` devolve candidatos ruins — para *Interstellar*: *Frankenstein Unbound*, *Lady Frankenstein*, *Barry Lyndon* (2026-10-08) | Rejeitado. Candidatos de similaridade vêm de `/recommendations` e de keywords compartilhadas ([Regra 2](02-REGRAS-DE-NEGOCIO.md#regra-2--similaridade-entre-filmes)). |
| `append_to_response=movie_credits` devolve o bloco **sem `id`**; o endpoint avulso `/person/{id}/movie_credits` tem | `id` opcional no schema. Toda página de pessoa respondia 503 até a correção (2026-10-08). |
| Alguns membros de equipe vêm sem `known_for_department` (filme 975225) | Campo opcional no schema; antes, o filme inteiro falhava. |
| Campos de texto vazios vêm como `""` (às vezes `null`) | Normalizados para `null` na fronteira: sinopse vazia é sinopse ausente. |
| Em `translations`, filme falado em português costuma ter o título pt-BR em branco | A regra de título de [`07-I18N.md`](07-I18N.md) cai no título original quando o idioma bate. |
| Reviews são filtradas por idioma | Sem nenhuma no locale, as em inglês, rotuladas. |
| `/movie/now_playing` é um discover por região com janela de datas própria | A região padrão vem do locale (pt-BR → BR, en-US → US). |
| `popularity` é proprietário, não documentado, muda todo dia | Usado só como percentil, nunca como número cru na tela. |
| `vote_average` é voto de **usuário**. Não existe nota de crítica | Sem eixo de crítica. [ADR 0004](adr/0004-sem-nota-de-critica.md) |
| O TMDB não guarda série temporal de voto nem de popularidade | Sem banco, não há histórico ([ADR 0008](adr/0008-somente-api-sem-banco.md)). |

**Nota de correção.** As séries `tmdb-global` da primeira versão das análises liam `total_results` cru. Com o teto de 20.001, todo ano desde 2012 virou exatamente 20.001 — uma linha reta que parecia estabilidade do cinema e era um limite da API. Nada falhava; o número só estava errado.

---

## Cliente TMDB

`apps/api/src/tmdb/tmdb-client.service.ts`. É o **único** lugar do projeto que fala com `api.themoviedb.org` — nenhum service, controller ou job monta request HTTP por conta própria. Uma instância por processo (`TmdbModule`): um limitador e um teto de taxa para o app inteiro.

- **Rate limit** — `p-limit` com concorrência 10 e teto de 20 req/s (`RateGate`, janela móvel de um segundo). Configurável por `TMDB_CONCURRENCY` e `TMDB_MAX_RPS`.
- **Retry** — backoff exponencial em `429`, `5xx` e erro de rede: cinco tentativas, com espera de 1 s, 2 s, 4 s e 8 s entre elas; depois, o erro sobe. Outro `4xx` falha na hora.
- **Timeout** — 10 s por tentativa, incluindo a leitura do corpo, não apenas a chegada dos headers. Corpos de respostas que serão repetidas são cancelados para liberar a conexão; uma transferência travada não pode ocupar um slot indefinidamente.
- **Validação** — toda resposta passa por um schema Zod de `tmdb.types.ts` antes de ser usada. Resposta do TMDB é `unknown` até validar.
- **Autenticação** — `Authorization: Bearer {TMDB_ACCESS_TOKEN}` (v4, preferido); sem ele, `api_key={TMDB_API_KEY}` (v3). Sem nenhum dos dois, toda chamada falha e vira `503 tmdb-unavailable`.
- **Erros** — o TMDB respondeu não-2xx: `TmdbHttpError` com o status (um 404 vira `movie-not-found`/`person-not-found`); rede, timeout ou falta de chave: `Error` comum, que vira `503 tmdb-unavailable`.
- **`append_to_response`** — sempre que serve: `credits,keywords,translations` para o registro do filme, `videos,watch/providers,reviews` para os extras, `movie_credits,translations` para a pessoa (a filmografia e a biografia en-US do fallback). Uma request em vez de três.
- **Log** — caminho, status e duração de cada request; aviso a cada nova tentativa.

### `DiscoverCounter` — contagem exata além do teto

`apps/api/src/tmdb/discover-counter.ts`. Toda contagem do projeto passa por aqui; ler `total_results` direto é bug.

1. Pergunta a contagem normal. Até 20.000: é a resposta — 1 request.
2. Acima disso, refaz a pergunta sobre o intervalo de `primary_release_date` — o da própria consulta, o do ano pedido, ou `[1870-01-01, {ano corrente + 15}-12-31]` quando não há filtro de data.
3. Divide o intervalo ao meio (`splitDateRange`, pura e testada) até cada fatia ficar abaixo do teto, e soma as fatias.
4. Consulta sem filtro de data contada por fatias perde os filmes sem data, que não caem em fatia nenhuma: `datedOnly: true`, e a UI diz isso. Consulta já filtrada por data nunca é `datedOnly`.
5. Um único dia ainda acima do teto devolve o piso com aviso no log. Nunca observado.

Custo: um ano típico, 1 request; um ano recente, ~10; os maiores países, algumas dezenas.

Evidência (2026-10-08): sem filtro, `with_origin_country=US`, `BR` e `JP`, todo ano desde 2012 e cada metade de 2023 voltaram exatamente 20.001. Contados por fatias: 2023 = 49.708 · 2024 = 54.089 · 2025 = 54.905 · 2026 (parcial) = 38.815 · década de 2010 = 267.435 · EUA = 414.404 · França = 68.348 · Reino Unido = 54.676 · Japão = 51.807 · Brasil = 28.006.

---

## Orçamento de requests

| O quê | Requests | Quando |
|---|---|---|
| Referência estatística | ~110 | sob demanda; boot + 08:30 UTC com aquecimento habilitado |
| Séries globais (251 países + anos de 1950 até o corrente) | ~1.000 | sob demanda; boot + 08:45 UTC com aquecimento habilitado |
| Registro de um filme | 1 | por filme, a cada 6 h |
| Similares de um filme | 2 listas + até 30 registros (cacheados) | por filme, a cada 24 h |
| Extras de um filme | 1, mais 1 se faltar review no locale | por filme e locale, a cada 6 h |
| Pessoa | 2 (pessoa com créditos + gêneros) | por pessoa e locale, a cada 1 h |
| Análise por gênero | ~40 contagens, mais fatias | por combinação de filtros, a cada 24 h |
| *Seleção oficial* | 8 páginas | por locale, a cada 24 h |
| `/health` e `/health/live` | 0 | diagnóstico passivo e disponibilidade HTTP |

## Cache

TTLs por chave em [`03-MODELO-DE-DADOS.md`](03-MODELO-DE-DADOS.md#cache--o-que-fica-em-memória-e-por-quanto-tempo). Em resumo: busca 5 min · em alta 1 h · pessoa 1 h · registro, em cartaz e extras 6 h · similares, gêneros e contagens 24 h · listas de configuração do TMDB 7 dias.

---

## Jobs agendados

Dois `@Cron` dentro do processo da API — sem worker, sem fila. Os dois declaram `timeZone: 'UTC'`, então o horário é UTC em qualquer máquina — no container e em desenvolvimento. Até 2026-10-10 não declaravam, e o horário era o do relógio do processo: UTC no container, o fuso local em desenvolvimento.

| Job | Quando | O que faz | Se falhar |
|---|---|---|---|
| `ReferenceService.refresh` | `@Cron('30 8 * * *', { timeZone: 'UTC' })` (08:30 UTC) | recalcula a referência estatística | loga aviso; a última referência continua servindo |
| `AnalyticsService.warmGlobalCounts` | `@Cron('45 8 * * *', { timeZone: 'UTC' })` (08:45 UTC) | recalcula as contagens dos 251 países e a série por ano (janela padrão) e grava nas chaves que as rotas leem | loga aviso; as rotas calculam sob demanda |

`TMDB_WARMUP_ENABLED=true` habilita o aquecimento completo no boot e os dois jobs. `TMDB_REFERENCE_WARMUP_ENABLED=true` habilita somente a referência (~110 chamadas), em segundo plano após HTTP estar disponível e às 08:30 UTC; não aquece as séries analíticas (~1.000 chamadas). Os dois flags são `false` por padrão. A EC2 usa apenas o flag de referência, reduzindo a espera do primeiro visitante sem iniciar as análises em lote. As leituras continuam calculando e cacheando sob demanda; chamadas simultâneas da referência compartilham o cálculo. Se o TMDB falha, a última referência serve; sem nenhuma, a rota responde `503 tmdb-unavailable` e a próxima leitura tenta novamente.

### O que deixou de existir

| Antes | Por que acabou |
|---|---|
| Bootstrap (carga inicial do corpus) | Não há corpus. |
| Job diário: popularidade pelo arquivo de export, mudanças por `/movie/changes`, rotação de votos, snapshot | Não há o que atualizar: tudo é lido ao vivo. |
| Job semanal de similaridade | A similaridade é calculada na leitura e cacheada 24 h. |
| `SyncRun` e checkpoint | Sem job de carga, sem execução para registrar. |

---

## Observabilidade

Logs que importam: `Reference computed in …s: N=…, C=…, … popularity knots.` · `Warmed global counts: … countries, … years.` · avisos de falha na renovação da referência e no aquecimento · novas tentativas do cliente · fatia de um dia ainda no teto.

| Sintoma | Causa provável |
|---|---|
| `/health` com `tmdb: down` | chave ausente, ou a última leitura falhou por autenticação/rede/indisponibilidade |
| `/health` com `tmdb: unknown` | processo recém-iniciado, nenhuma leitura de dado ainda |
| `/health` com `reference: null` | a primeira leitura que pontua ainda não calculou a referência, ou seu cálculo falhou |
| `C` fora de 6,0–7,0 | o filtro de elegibilidade não está sendo aplicado — Regra 4 quebrada |
| `N` caindo de um dia para o outro | filtro mudou, ou uma contagem escapou do `DiscoverCounter` |
| Alguma contagem exatamente 20.001 | alguém leu `total_results` sem passar pelo `DiscoverCounter` |
| Muitos avisos de `429` | concorrência ou `TMDB_MAX_RPS` mal configurados |

---

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `TMDB_ACCESS_TOKEN` | — | v4 Bearer, preferido |
| `TMDB_API_KEY` | — | v3, alternativa ao token |
| `TMDB_MAX_RPS` | 20 | teto de requests por segundo |
| `TMDB_CONCURRENCY` | 10 | requests em voo |
| `TMDB_WARMUP_ENABLED` | `false` | habilita aquecimento em lote no boot e os dois jobs diários |
| `TMDB_REFERENCE_WARMUP_ENABLED` | `false` | habilita só referência no boot e às 08:30 UTC; EC2 usa `true` |
| `CACHE_MAX_ENTRIES` | 1.000 | limite LRU positivo, teto 5.000; a EC2 usa 500 |
| `API_PORT` | 3001 | porta da API |
| `NODE_ENV` | — | `development` / `production` |
| `WEB_ORIGIN` | `http://localhost:3000` | origem liberada no CORS da API (`apps/api/src/main.ts`) — o browser chama a API na busca, no painel do mapa e na troca de região; no `.env.example` e no `docker-compose.yml` |
| `API_URL` | `http://localhost:3001` | chamadas server-side do Next para a API (`http://api:3001` no Compose) |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | chamadas do browser para a API |

Não existem mais `DATABASE_URL`, `POSTGRES_*` nem `SYNC_*`.
