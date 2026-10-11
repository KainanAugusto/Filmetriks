# ADR 0001 — Postgres como substrato estatístico, não espelho do TMDB

**Status:** superado por [ADR 0008](0008-somente-api-sem-banco.md) · 2026-10-08

## Contexto

A proposta original previa espelhar o catálogo do TMDB no Postgres, incluindo uma feature de "Movie Map" com contagens do tipo *"🇺🇸 USA 42.381 filmes"*. Esse número só existe se o catálogo inteiro estiver no banco.

O TMDB tem mais de um milhão de filmes. Espelhar significa:

- ~1M detail calls na carga inicial → 7h+ mesmo a 40 req/s;
- dezenas de GB;
- re-sync permanente de um catálogo majoritariamente composto de filmes com zero ou poucos votos;
- backup e migration lentos, num projeto que roda auto-hospedado.

Contra a restrição explícita de custo zero e sem over-engineering.

Ao mesmo tempo, uma investigação do que o produto realmente precisa mostrou que boa parte não depende de banco nenhum:

- filmografia completa de uma pessoa com nota de cada filme → `/person/{id}/movie_credits`, **uma call**;
- contagem de filmes por país → `/discover/movie?with_origin_country=BR` devolve `total_results`, **uma call**;
- contagem por ano → mesmo padrão;
- busca e dados brutos de um filme → passthrough.

E o que só existe com banco:

1. **Percentil** — não se calcula a partir de um item; exige a distribuição do corpus.
2. **Prior bayesiano** — exige a média de `vote_average` de todo o corpus.
3. **Similaridade própria** — comparar contra centenas de candidatos; on-demand seriam ~100 calls por request.
4. **Histórico** — `popularity` muda todo dia e o TMDB não guarda série temporal.
5. **Agregação cruzada** — nota média por gênero × ano × idioma; o TMDB não tem endpoint de agregação.

## Decisão

O Postgres guarda um **corpus curado de ~20.000 filmes** (`vote_count >= 100`), que funciona como substrato estatístico para cálculo próprio. Não é cópia do TMDB.

O que fica fora do corpus continua acessível por **passthrough cacheado**: a página abre normalmente, com `indexed: false`, sem percentil e sem similares.

Contagens globais (país, ano) vêm de `total_results` do `/discover` — números **globais reais**, ~50 calls cacheadas por dia, zero linha no banco.

## Consequências

**Positivas**
- Carga inicial de ~40–45 min em vez de 7h+; banco de ~400MB em vez de dezenas de GB.
- O Movie Map ganhou números globais reais, melhores que os do corpus, e mais baratos.
- Corpus com `vote_count >= 100` tem estatística confiável. Incluir filmes de 3 votos degradaria percentis e similaridade.
- Cabe em qualquer VPS. Backup é trivial.

**Negativas**
- Existe um estado de produto a projetar e explicar: *filme fora do corpus*. Tratado como decisão visível em [`06-PAGINAS-E-UX.md`](../06-PAGINAS-E-UX.md), não como erro.
- Nota média por gênero é do corpus, não global. Exige rótulo de origem em todo gráfico — a API devolve `source` para isso.
- Filme de nicho recente não tem similares até acumular 100 votos.

## Alternativas descartadas

**Espelhar tudo.** Custo desproporcional ao ganho. O ganho real era um número no mapa, resolvido por `total_results`.

**Não usar banco.** Elimina percentil, prior bayesiano, similaridade própria, histórico e agregação — ou seja, o produto inteiro. Sobraria um proxy de API.

**Corpus de 50k (`vote_count >= 20`).** Sync de ~1h30, 1.5GB, e filmes com 20 votos têm média instável que entra como ruído nos rankings mesmo com prior.
