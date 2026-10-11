# 02 — Regras de negócio

> Este é o documento normativo do projeto. As fórmulas, pesos, limiares e a construção da referência estatística aqui **são** a especificação. Código que divergir deste documento está errado. Mudança de regra começa aqui e só depois vai para o código, no mesmo commit.

---

## Regra 1 — Filmetriks Score

Índice composto, escala 0–100. Três componentes, todos derivados de dados que o TMDB realmente fornece, todos medidos contra a [referência estatística](#referência-estatística) do dia.

### Componente Q — Quality (peso 0.55)

Média bayesiana ponderada. Corrige o problema central de qualquer ranking por nota média: um filme com 3 votos e média 10.0 não pode superar um filme com 27 mil votos e média 8.7.

```
Q = (v / (v + m)) * R  +  (m / (v + m)) * C
```

| Símbolo | Significado | Origem |
|---|---|---|
| `R` | `vote_average` do filme (0–10) | TMDB, campo do próprio filme |
| `v` | `vote_count` do filme | TMDB, campo do próprio filme |
| `m` | 100 — votos para peso pleno | `ELIGIBILITY_MIN_VOTE_COUNT`, o mesmo limiar da Regra 4 |
| `C` | média de `vote_average` do conjunto elegível (Regra 4) | referência do dia |

```
Q_norm = Q / 10          →  0..1
```

A intuição: quanto menos votos um filme tem, mais o `Q` dele é puxado para a média dos elegíveis. Com `v = m`, o peso é meio a meio. Com `v = 10m`, o voto próprio domina.

### Componente E — Engagement (peso 0.25)

Percentil de votos dentro do conjunto elegível: a fração dos filmes elegíveis com no máximo `v` votos.

```
E = #{ elegíveis com vote_count ≤ v } / N     →  0..1
```

Duas decisões embutidas:
- **Log** porque contagem de votos é distribuição de cauda longa: a curva é interpolada e desenhada em escala log, e o valor cru exibido no breakdown é `ln(1 + v)`. Ordenar por `ln(1 + v)` ou por `v` dá a mesma ordem, então o percentil é o mesmo — o log muda a leitura, não o número.
- **Percentil** porque `ln(1 + 27000) = 10,2` não comunica nada a um usuário. "Está acima de 96% dos elegíveis" comunica.

### Componente M — Momentum (peso 0.20)

Percentil de `popularity` dentro do conjunto elegível.

```
M = #{ elegíveis com popularity ≤ p } / N     →  0..1
```

`popularity` é um número proprietário do TMDB, não documentado publicamente, que muda todo dia. Usar o valor cru na tela seria exibir uma unidade sem significado. O percentil é interpretável e estável em escala.

### Composição

```
FS = 100 * ( 0.55 * Q_norm  +  0.25 * E  +  0.20 * M )
```

Os pesos somam 1.0 — o módulo de constantes lança erro no import se não somarem. Se mudarem, precisam continuar somando 1.0 e este documento precisa mudar junto.

Contribuição de cada componente em pontos: `100 × peso × normalizado`. As três somam `FS` por construção, sem arredondamento.

### Referência estatística

Percentil e prior precisam da distribuição dos filmes elegíveis, não das linhas. A referência reconstrói essa distribuição a partir de contagens exatas do próprio TMDB — o `total_results` do `/discover/movie` —, sem copiar catálogo ([ADR 0008](adr/0008-somente-api-sem-banco.md)). Código: `apps/api/src/reference/`.

**O conjunto elegível como filtro do `/discover`** — a Regra 4, aplicada pelo próprio TMDB:

```
vote_count.gte=100 · include_adult=false · include_video=false
primary_release_date.gte=1870-01-01 · primary_release_date.lte={ano corrente + 15}-12-31
```

O intervalo de datas explícito é o que aplica `release_date != null`: filme sem data não cai em intervalo nenhum. Toda contagem passa pelo `DiscoverCounter`, que contorna o teto de 20.001 do `total_results` ([`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md)).

| Peça | Como é lida | Requests |
|---|---|---|
| `N` | `count(vote_count ≥ 100)` — o primeiro nó de votos | — |
| Nós de votos | `count(vote_count ≥ t)` para cada `t` de `REFERENCE_VOTE_COUNT_THRESHOLDS` (31 limiares, de 100 a 50.000) | 31 |
| Histograma de notas | `count(vote_average ≥ x)` para cada borda de `REFERENCE_RATING_EDGES` (33 bordas; a borda 0 é `N`, sem request). Faixa *i* = contagem na borda *i* − contagem na borda *i+1*. Faixas de 0,1 entre 6,0 e 8,0, onde está a massa; a borda 10.01 fecha a última faixa em `[9, 10]` | 32 |
| `C` | média do histograma, cada faixa contada no seu ponto médio | — |
| Nós de popularidade | páginas de `sort_by=popularity.desc` em `REFERENCE_POPULARITY_DESC_PAGES` (14) e de `popularity.asc` em `REFERENCE_POPULARITY_ASC_PAGES` (8), 20 filmes por página. Posição na descendente: `(página − 1) · 20 + j + 1`; na ascendente: `N − ((página − 1) · 20 + j)` | 22 |

São 85 requests, mais as fatias que o `DiscoverCounter` abre nas contagens acima de 20.000 — cerca de 110 no total.

**E, por interpolação nos nós de votos.** `E(v) = (N − atLeast(v + 1)) / N`, onde `atLeast(x)` é a quantidade de elegíveis com pelo menos `x` votos:
- igual a `N` até o primeiro limiar;
- entre dois nós, interpolação log-log — log do limiar contra log da contagem, porque votos são uma cauda de lei de potência;
- linear quando um dos dois nós é zero, onde o log não existe;
- além do último nó, a contagem do último nó.

O resultado é limitado a 0..1.

**M, por interpolação nos nós de popularidade.** `M(p) = (N − morePopular(p)) / N`, onde `morePopular(p)` é a posição interpolada linearmente em `ln(p + 0,001)` entre nós consecutivos — popularidade também é cauda longa. Popularidade igual ou acima do primeiro nó: ninguém acima (`M = 1`). Abaixo do último nó: `N − 1` acima.

Duas correções nos nós de popularidade:
- **O meio é inalcançável.** O teto de 500 páginas do `/discover` deixa cada direção chegar a 10.000 filmes. Com `N = 23.531`, cerca de 3.500 posições do meio não são lidas por nenhuma das duas; a interpolação entre o último nó de cada ponta cobre o vão.
- **A ordem do TMDB não é perfeitamente monótona.** A página 1 de 2026-10-08 listou 927,2 antes de 957,9. Os nós são ordenados por posição, posições repetidas ficam com o maior valor, e a sequência é forçada a não crescer.

**Ciclo de vida.** Calculada na primeira leitura que precisa de score e renovada sob demanda após 24 h. Com `TMDB_REFERENCE_WARMUP_ENABLED=true` ou `TMDB_WARMUP_ENABLED=true`, também é aquecida em segundo plano após abrir HTTP e às 08:30 UTC (`@Cron('30 8 * * *', { timeZone: 'UTC' })`). A EC2 habilita só o flag de referência. Fica no próprio `ReferenceService`, não no cache LRU: é um objeto pequeno do qual todo score depende e que nunca pode ser despejado. Se a renovação falha, a última referência calculada continua servindo; se ainda não existe nenhuma, as rotas que pontuam respondem `503 tmdb-unavailable`. Chamadas simultâneas compartilham o mesmo cálculo.

**Validação (2026-10-08).** Calculada em 6,5 s: `N = 23.531`, `C = 6,474`. A média exata dos 23.468 filmes do banco, medida antes de apagá-lo, era 6,4769 — erro de 0,003. O Filmetriks Score de *Interstellar* deu 91,64 nas duas formas: percentis exatos sobre o banco e referência por contagens.

### Reprodutibilidade

Nada é gravado. O score é recalculado a cada leitura, a partir dos campos do filme no TMDB e da referência do dia, pelas mesmas funções puras em todo lugar — card de lista, página do filme, página de score, comparação, similares, timeline de pessoa. Todo resumo de score carrega `referenceComputedAt`; a página de score mostra a referência inteira.

Mesmos campos + mesma referência = mesmo número. Duas telas podem divergir na casa decimal quando leem o filme em momentos diferentes — um card de busca vem de uma lista com até 5 min, a página do filme de um registro com até 6 h. A diferença é a deriva real do TMDB no intervalo, nunca a regra.

### O que a página de score precisa mostrar

`/movies/[id]/score` exibe, para cada componente: valor cru, valor normalizado, peso, contribuição em pontos e os inputs. Mais a referência do dia (`C`, `m`, `N`, data do cálculo), as três curvas contra as quais o filme foi medido, com o filme marcado — prontas da API, campo `curves` de [`04-API-CONTRATO.md`](04-API-CONTRATO.md) —, e a soma final conferindo com `filmetriksScore`. Um visitante tem que conseguir refazer a conta no papel e chegar no mesmo número.

### Rejeitado — e por quê

Quatro entradas foram consideradas e recusadas. Elas aparecem em quase toda proposta de "score de filme" e cada uma quebra o índice de um jeito específico.

| Entrada rejeitada | Motivo |
|---|---|
| `release_recency` como termo **positivo** | Um lançamento do mês passado passaria à frente de *Um Sonho de Liberdade*. Recência não é qualidade. Entra apenas como amortecedor de confiança — ver Regra 5. |
| `genre_popularity` | Circular: premia o filme por pertencer a um gênero popular. Mede o gênero, não o filme. Todo Drama bateria todo Documentário independente de qualidade. Vira métrica separada em analytics. |
| `critic_score` | Não existe no TMDB. [ADR 0004](adr/0004-sem-nota-de-critica.md) |
| `audience_score` separado de `rating` | Também não existe. O TMDB tem **um** `vote_average`, que já é voto de audiência. Exibir os dois seria o mesmo dado com dois rótulos. |

---

## Regra 2 — Similaridade entre filmes

Escala 0–1, exibida em porcentagem. Soma ponderada de comparações por feature.

| Feature | Peso | Método |
|---|---|---|
| Keywords | 0.30 | Jaccard |
| Gêneros | 0.30 | Jaccard, por id |
| Top 5 do elenco (`order < 5`) | 0.15 | Jaccard |
| Diretor | 0.10 | binário — 1 se compartilham ao menos um diretor, 0 se não |
| Produtoras | 0.05 | Jaccard |
| Proximidade de década | 0.05 | `max(0, 1 - |Δdécadas| / 5)`, década = `⌊ano / 10⌋` |
| Proximidade de qualidade | 0.05 | `max(0, 1 - |Q_a - Q_b| / 10)`, `Q` da Regra 1 com a referência do dia |

```
Jaccard(A, B) = |A ∩ B| / |A ∪ B|        Jaccard(∅, ∅) = 0
similarity    = Σ (peso_i × valor_i)
```

Dois conjuntos vazios valem 0, não 1: uma feature ausente (filme sem keywords) não pode inflar a similaridade, só deixar as outras carregarem o sinal.

Keywords e gêneros carregam 60% do peso combinado porque são os campos de maior sinal temático — é o que faz *Interstellar* aproximar de *Contato* e não de qualquer outro filme do Nolan.

### Candidatos — ao vivo, de duas listas do TMDB

Sem banco não há como comparar um filme contra todos. O TMDB propõe quem é medido; a nossa fórmula decide a ordem. Código: `apps/api/src/movies/similarity.service.ts`.

1. **Coocorrência de público:** `/movie/{id}/recommendations`, página 1 → itens com `vote_count ≥ 100`, exceto o próprio filme → os 15 primeiros (`SIMILARITY_CANDIDATES_PER_SOURCE`).
2. **Tema:** `/discover/movie` com `with_keywords` = as 8 primeiras keywords do filme (`SIMILARITY_KEYWORDS_QUERIED`) em OU, `vote_count.gte=100`, `sort_by=vote_count.desc`, página 1 → exceto o próprio filme → os 15 primeiros. Filme sem keywords pula esta fonte.
3. As duas listas são intercaladas, uma de cada, e deduplicadas: até 30 candidatos.
4. O `MovieRecord` de cada candidato é lido (cache de 6 h; um que falha é descartado, não derruba a lista). Só candidatos elegíveis (Regra 4) seguem, e cada um é pontuado pela tabela acima.
5. Ordem: similaridade decrescente; no empate, menor id. O resultado inteiro fica em cache 24 h por filme, sem idioma — gêneros guardados por id, nomes resolvidos no locale na hora da leitura.

`/movies/:id/similar` devolve os primeiros `limit` (padrão 12, máximo 20). Uma fonte fora do ar não derruba a outra; as duas fora → lista vazia, que é resposta válida.

**Rejeitado: o `/movie/{id}/similar` do TMDB.** Avaliado em 2026-10-08: para *Interstellar* devolveu *Frankenstein Unbound*, *Lady Frankenstein* e *Barry Lyndon*. Recomendações (quem viu um, viu o outro) e keywords compartilhadas (do que o filme trata) são as duas fontes que dão candidatos com sentido para a fórmula.

Custo a frio: o registro do filme, 2 listas e até 30 registros — ~1,7 s para *Interstellar* (2026-10-08). Vizinhos medidos: *The Martian* 0,441, o mesmo valor da era com banco; *A.I.* 0,394.

### `sharedFeatures` — a explicação

Cada vizinho carrega **por que** casou, produzido no mesmo cálculo do score. Exemplo de forma:

```json
{
  "genres": ["Science Fiction", "Drama"],
  "keywords": ["space", "time travel"],
  "director": "Christopher Nolan",
  "cast": ["Matthew McConaughey"]
}
```

- `genres`: nomes no locale da requisição;
- `keywords`: como o TMDB as dá — o TMDB não traduz keywords;
- `director`: o primeiro diretor em comum, ou `null`;
- `cast`: os nomes em comum entre os top 5 dos dois filmes.

É isso que alimenta o "porquê" da interface. A explicação é o próprio resultado do cálculo, não inferência à parte: a UI nunca adivinha o motivo, e o motivo mostrado é exatamente o que entrou na conta.

### Invariantes

- Um filme nunca é vizinho de si mesmo (excluído das duas listas e do cálculo).
- A fórmula é simétrica; a vizinhança não. Os candidatos são por filme: A pode ter B entre os vizinhos sem que B tenha A.
- Só filmes elegíveis têm vizinhos e são vizinhos. Filme não elegível → `404 movie-not-eligible` em `/similar`.
- Score 1.0 exige keywords, gêneros, top 5 do elenco e produtoras idênticos, ao menos um diretor em comum, mesma década e mesmo `Q`. Filmes-companheiros chegam perto, e isso é real, não bug: *Little Forest: Summer/Autumn* × *Little Forest: Winter/Spring* mediu 0,9999 (2026-10-08); os dois *Pokémon* Black/White também.
- Filme sem keywords ainda recebe vizinhos — pela lista de recomendações, pontuados por gênero, elenco e o resto, com score naturalmente mais baixo.

---

## Regra 3 — Recomendações

Stateless. Sem conta, sem histórico persistido. O usuário escolhe 3 a 5 filmes; a seleção vive no endereço da página (`/discover?picks=…`), e nada é guardado no navegador nem no servidor.

**Entrada:** `{ movieIds: number[] }`, 3 a 5 ids sem repetição, todos elegíveis (Regra 4).

**Algoritmo:**

1. Para cada escolha, ler seus vizinhos da Regra 2 (cache de 24 h por filme) — até `RECOMMEND_NEIGHBORS` = 30, ou seja, todos os candidatos pontuados.
2. Agrupar por filme candidato e **somar** as similaridades.
3. Remover os próprios escolhidos do resultado.
4. Ordenar pela soma, decrescente (empate: menor id). Cortar em 20.
5. `matchPercent` = `(soma / número de escolhidos) × 100`, arredondado.
6. `reasons` = as features mais frequentes nas `sharedFeatures` que contribuíram (gênero, keyword, diretor, elenco), no máximo 4, já no locale.
7. `becauseOf` = as escolhas que puxaram o filme, da maior contribuição para a menor.

Os passos 2–7 são uma função pura (`apps/api/src/recommendations/recommendation.aggregator.ts`); o service só faz I/O.

**Por que somar e não fazer média:** somar premia o filme que aparece como vizinho de *vários* dos escolhidos. Um filme com 0.6 de similaridade com quatro escolhidos é uma recomendação melhor que um filme com 0.9 de similaridade com apenas um.

**Propriedade a preservar:** o resultado tem que refletir a *seleção*, não a popularidade. Verificado em 2026-10-08 com *Interstellar*, *A Chegada*, *Blade Runner 2049* e *Duna*: *The Hunger Games*, *Mad Max: Fury Road*, *The Martian*, *Dune: Part Two*, *A.I.*, *Solaris*, *The Matrix*… — dominado por ficção científica; ~3,5 s a frio. Se filmes populares sem relação vazarem para o topo, o bug está nos pesos ou nos candidatos da similaridade, não no agregador.

---

## Regra 4 — Elegibilidade

Um filme recebe Filmetriks Score se, e somente se, **todas** as condições valerem:

```
vote_count >= 100
adult      == false
video      == false
release_date != null
```

- **`vote_count >= 100`** é o limiar estatístico. Abaixo disso a média é instável e o filme entraria como ruído nos rankings e na similaridade. É o mesmo valor de `m` na Regra 1 — não é coincidência: elegibilidade e prior bayesiano são a mesma decisão sobre o que conta como amostra confiável.
- **`video == false`** exclui itens que não são filmes de cinema (making-of, gravações de show).
- **`release_date != null`** porque década e recência são features obrigatórias.

**Aplicada ao vivo.** `isEligible`, função pura em `score.calculator.ts`, roda sobre os campos do próprio filme a cada leitura. Não há corpus para entrar ou sair: um filme passa a ter score assim que o TMDB reporta o centésimo voto (dentro do TTL do registro, 6 h).

**A mesma regra define a referência.** Expressa como filtro do `/discover` ([Referência estatística](#referência-estatística)), ela delimita o conjunto contra o qual `E`, `M` e `C` são medidos. O score de um filme é medido exatamente contra o conjunto ao qual ele pertence.

**Filme não elegível tem página completa, sem score:** *Fora de competição*. Sem similares, fora das recomendações, `404 movie-not-eligible` em `/score` e `/similar`. Não é erro — ver [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md).

---

## Regra 5 — Score provisional

```
is_provisional = release_date >= (hoje - 45 dias)  AND  vote_count < 500
```

Filme recém-lançado ainda está acumulando votos. O `Q` dele está sendo fortemente puxado para `C` pelo prior, e o `M` dele está inflado pelo pico de atenção do lançamento. O número é tecnicamente correto mas instável.

**A UI mostra um selo, com o texto no próprio selo — legível sem tooltip, em toque. O número não é alterado.**

Essa é a diferença entre este projeto e a proposta original, que usava recência para *inflar* o score. Inflar quebra o índice — um lançamento medíocre subiria acima de clássicos. Sinalizar instabilidade informa o usuário sem corromper o cálculo.

---

## Constantes do sistema

Um único lugar no código (`apps/api/src/intelligence/constants.ts`), espelhado aqui:

```ts
ELIGIBILITY_MIN_VOTE_COUNT = 100        // Regra 4 e `m` da Regra 1
SCORE_WEIGHTS = { quality: 0.55, engagement: 0.25, momentum: 0.2 }

// Referência estatística (Regra 1)
REFERENCE_VOTE_COUNT_THRESHOLDS = [
  100, 110, 125, 150, 175, 200, 250, 300, 400, 500, 650, 800, 1_000, 1_250,
  1_600, 2_000, 2_500, 3_200, 4_000, 5_000, 6_500, 8_000, 10_000, 13_000,
  16_000, 20_000, 25_000, 30_000, 36_000, 42_000, 50_000,
]
REFERENCE_RATING_EDGES = [
  0, 3, 4, 4.5, 5, 5.25, 5.5, 5.75, 6, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8,
  6.9, 7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8, 8.25, 8.5, 9, 10.01,
]
REFERENCE_POPULARITY_DESC_PAGES = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 500]
REFERENCE_POPULARITY_ASC_PAGES  = [1, 2, 5, 13, 34, 89, 233, 500]

SIMILARITY_WEIGHTS = {
  keywords: 0.3, genres: 0.3, cast: 0.15, director: 0.1,
  companies: 0.05, decade: 0.05, quality: 0.05,
}
SIMILARITY_CANDIDATES_PER_SOURCE = 15   // por fonte: recomendações; keywords
SIMILARITY_KEYWORDS_QUERIED      = 8
SIMILARITY_RESULTS               = 12
SIMILARITY_CAST_DEPTH            = 5    // order < 5

RECOMMEND_NEIGHBORS   = 2 * SIMILARITY_CANDIDATES_PER_SOURCE   // 30
RECOMMEND_RESULTS     = 20
RECOMMEND_MIN_PICKS   = 3
RECOMMEND_MAX_PICKS   = 5
RECOMMEND_MAX_REASONS = 4

PROVISIONAL_DAYS      = 45
PROVISIONAL_MAX_VOTES = 500

PERSON_MIN_MOVIES_FOR_AVERAGE = 3
PERSON_MIN_VOTE_COUNT         = 50
GROUP_MIN_MOVIES_FOR_SHARE    = 10      // gênero, país
```

**Fonte única (2026-10-10):** `SIMILARITY_RESULTS`, `RECOMMEND_MIN_PICKS` e `RECOMMEND_MAX_PICKS` são definidos em `packages/shared` junto dos schemas que os aplicam — `movieSimilarQuerySchema` (`limit` padrão `SIMILARITY_RESULTS`, máximo 20) e `recommendationRequestSchema` (de `RECOMMEND_MIN_PICKS` a `RECOMMEND_MAX_PICKS` ids) — e `constants.ts` os reexporta. Mudar o valor muda o comportamento nos dois apps.

Fora de `constants.ts`, mas também regra:

| Valor | Onde | Papel |
|---|---|---|
| `WELL_RATED_THRESHOLD = 7` | `packages/shared/src/schemas/analytics.ts` | "bem avaliado" nas análises: `vote_average ≥ 7` |
| `TMDB_TOTAL_RESULTS_CAP = 20_000` | `apps/api/src/tmdb/discover-counter.ts` | acima disso o `total_results` é piso (20.001) |
| `EARLIEST_RELEASE_DATE = '1870-01-01'` | idem | início do intervalo de datas da Regra 4 no `/discover` |
| `COUNTRY_SCALE_THRESHOLDS = [10, 100, 1_000, 10_000, 100_000]` | `apps/api/src/analytics/global-series.ts` | faixas do mapa |
| Pool da *Seleção oficial*: `/movie/top_rated` páginas 1–5 + elegíveis mais votados páginas 1–3; top 10 | `apps/api/src/analytics/analytics.service.ts` | home |
| `RELEASES_DEFAULT_FROM_YEAR = 1950` | idem | janela padrão de filmes por ano |
| `CURVE_POINTS = 48` | `apps/api/src/reference/scoring.ts` | pontos de cada curva da página de score |

---

## Testes obrigatórios

As funções puras abaixo têm teste unitário com casos fixos. Casos de borda que **têm** que estar cobertos:

**Score** (`score.calculator.spec.ts`):
- `vote_count = 0` → `Q` deve ser exatamente `C`
- `vote_count = 100` (exatamente `m`) → `Q` deve ser exatamente `(R + C) / 2`
- `vote_count` muito alto → `Q` deve convergir para `R`
- soma das contribuições deve bater com `filmetriksScore` exatamente
- `isEligible`: aceita exatamente 100 votos; rejeita 99, adulto, vídeo e sem data
- provisional: limite de 45 dias inclusivo; sem data nunca é provisional

**Referência** (`reference.math.spec.ts`):
- histograma a partir das contagens "pelo menos"; `C` no ponto médio das faixas; histograma vazio → 0
- `E` exato num nó, monótono entre nós, 1 acima do último nó, sempre em 0..1
- `M` exato num nó, monótono, 1 para o mais popular
- normalização dos nós de popularidade com o caso real de 2026-10-08 (927,2 antes de 957,9)

**Contagem** (`discover-counter.spec.ts`):
- `splitDateRange` cobre o intervalo sem sobreposição nem buraco; um único dia não se divide
- contagem acima do teto reconstruída exatamente por fatias; sem filtro de data → `datedOnly`

**Similaridade** (`similarity.calculator.spec.ts`):
- filme sem keywords → não pode lançar erro nem dividir por zero
- conjuntos idênticos → Jaccard = 1; disjuntos → 0; dois vazios → 0
- diferença de décadas > 5 → componente de década = 0, não negativo
- `sharedFeatures` só com a interseção

**Recomendação** (`recommendation.aggregator.spec.ts`):
- soma vence média; escolhidos removidos; `matchPercent`; corte em `maxResults`; ordem de `becauseOf`; `reasons` por frequência

Cobertura ampla de e2e não é objetivo. O valor está em travar estas regras contra regressão.
