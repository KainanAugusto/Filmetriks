# Filmetriks

**Data-driven movie discovery and analytics.**

Live: [kainan.site/portfolio/filmetriks](https://kainan.site/portfolio/filmetriks/)

A platform that turns movie metadata into metrics, rankings and explainable recommendations — with the math open on screen.

> Project documentation is in Portuguese, under [`docs/`](docs/). Start at [`docs/00-VISAO.md`](docs/00-VISAO.md).

---

## What it does

Thousands of movie catalogs answer *"what are this movie's details?"* Filmetriks answers the questions that come after:

- Is this movie **good**, or just popular right now?
- **Why** is this movie being recommended to me?
- How has cinema shifted across genre, decade and country?

Average rating alone answers none of them. A movie with 3 votes averaging 10.0 outranks *The Godfather* in any naive ranking. Popularity measures present attention, not quality. And "similar movies" without an explanation is a black box.

### Three capabilities

**Filmetriks Score** — a composite 0–100 index combining statistically corrected quality, engagement and momentum. Every movie has a page showing the entire calculation: raw values, normalized values, weights, the distributions it was measured against, and the constants of the day's reference. You can redo the math on paper and land on the same result.

**Explainable similarity** — "94% match" comes with *why*: the shared keywords, genres and people that produced the number.

**Cinema analytics** — numbers no API ships ready-made: the share of well-rated movies per genre, exact movie counts per year, decade and country, a person's career film by film.

### Pages

| Route | What it shows |
|---|---|
| `/` | The live reference (eligible count, mean `C`), the rating curve, now playing, *Official selection* vs *Trending today* |
| `/movies/[id]` | A movie, its score panel, trailer, where to watch (JustWatch, any region), cast, similar movies with *why*, reviews |
| `/movies/[id]/score` | The whole calculation, component by component, with the curves the movie was measured against |
| `/people/[id]` | A career retrospective: per-role numbers, top genres, a year × rating chart, the full filmography with each film's score |
| `/discover?picks=…` | Pick 3–5 movies and get ranked, explained recommendations. The picks live in the URL — nothing is stored, and the link can be shared |
| `/compare?ids=…` | 2–4 movies side by side, every metric on its own row, with the leader of each row marked |
| `/analytics` | Well-rated share per genre, releases per year and decade, top countries — filterable by year range and original language |
| `/map?country=…` | A world choropleth of every TMDB movie by country of origin, with a per-country panel |
| `/method` | How it's measured: the rules in plain words, today's reference and the formulas, with weights read from the API |

---

## Engineering notes

The interesting part isn't the catalog — it's the layer on top of it.

**No database.** Everything is read live from the TMDB API, always through the project's own NestJS API (the TMDB key never reaches the browser), cached in a bounded in-memory LRU of 1,000 entries by default (500 on the shared EC2, configurable up to 5,000). There is no ETL to run, no migration to apply, nothing to back up. An earlier version kept a curated Postgres corpus of 23,468 movies; it worked, and it was removed on purpose. → [ADR 0008](docs/adr/0008-somente-api-sem-banco.md)

**A reference distribution rebuilt from counts.** Percentiles and a Bayesian prior need the *distribution* of eligible movies, not the rows. TMDB's `/discover` returns exact counts, so ~110 requests a day rebuild it: `count(vote_count ≥ t)` at 31 thresholds, `count(vote_average ≥ x)` at 33 rating edges, and popularity at known ranks from sorted pages. Validated against the database before it was dropped: the reconstructed mean `C` is 6.474 against an exact 6.4769, and *Interstellar* scores 91.64 both ways. → [Business rules](docs/02-REGRAS-DE-NEGOCIO.md)

**Bayesian prior on the quality component.** `Q = (v/(v+m))·R + (m/(v+m))·C`. The fewer votes a movie has, the more its score is pulled toward the mean of eligible movies — so a few hundred enthusiastic votes can't outrank tens of thousands of steady ones. Below 100 votes a movie gets no score at all: it is shown "out of competition".

**A silent API cap, found and worked around.** For any query matching more than 20,000 movies, `/discover` reports exactly `total_results = 20001`. Every release year since 2012, the US, Brazil and Japan all came back as 20,001 — a flat line that looked like data. Counts now bisect the release-date range until each slice is under the cap and sum the slices: 2025 has 54,905 movies; the 2010s, 267,435; the US, 414,404.

**Live, explainable similarity.** TMDB proposes the candidates (the movie's recommendations, plus movies sharing its keywords); our own weighted formula over keywords, genres, cast, director, studios, decade and quality decides the order — and records *why* each pair matched. *The Martian* sits at 0.441 from *Interstellar*, the same value the database version computed. TMDB's own `/similar` endpoint was evaluated and rejected: for *Interstellar* it returned *Frankenstein Unbound*.

**A render-ready API.** The frontend never aggregates, sorts or interpolates. Score curves, decades, map color buckets, localized and sorted country and language names, side-by-side comparison — all arrive ready to draw, validated by the same Zod schemas on both sides.

**No fabricated data.** TMDB has no critic score and no separate audience score — just one user `vote_average`. So there is no "critics" axis anywhere in the product. The three axes measure genuinely different things: corrected quality, engagement volume, present attention. → [ADR 0004](docs/adr/0004-sem-nota-de-critica.md)

**Things deliberately left out**, each with the reasoning written down: a database, momentum history, a global rank, authentication, Redis, TV series, embeddings, a separate route for directors. → [`docs/adr/`](docs/adr/)

---

## Stack

| Layer | |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · shadcn/ui · TanStack Query · next-intl · Recharts · motion |
| Backend | NestJS 11 · `@nestjs/schedule` · in-memory LRU cache — no database |
| Shared | Zod schemas as the single source of API contract |
| Infra | Docker Compose (api + web) |

Bilingual interface (English / Portuguese) with locale detection from `Accept-Language`.

---

## Running it

You need a free TMDB API key ([themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)). No database to set up.

```bash
cp .env.example .env        # add TMDB_ACCESS_TOKEN (or TMDB_API_KEY)
pnpm install
pnpm --filter shared build
pnpm dev                    # api :3001 · web :3000
```

Optional — the world map's geometry is pre-projected and committed (`apps/web/src/data/world-map.json`). Regenerate it only after bumping `world-atlas` or changing the projection:

```bash
pnpm --filter web map:build
```

Or the whole stack in containers:

```bash
docker compose up --build   # api + web
```

By default, reference and analytics are computed and cached on demand. The shared EC2 sets `TMDB_REFERENCE_WARMUP_ENABLED=true` to prime only the ~110-request reference in the background after HTTP starts and daily. The separate `TMDB_WARMUP_ENABLED` flag stays false, avoiding ~1,000 analytics requests at boot. Container healthchecks use lightweight local endpoints; `/health` reports the last observed TMDB result without probing it.

---

## Documentation

| | |
|---|---|
| [00 — Visão](docs/00-VISAO.md) | Problem, positioning, non-goals |
| [01 — Arquitetura](docs/01-ARQUITETURA.md) | API-only architecture, data flow, cache |
| [02 — Regras de negócio](docs/02-REGRAS-DE-NEGOCIO.md) | Score, reference distribution, similarity, recommendations — normative |
| [03 — Modelo de dados](docs/03-MODELO-DE-DADOS.md) | No database: what lives in memory, for how long, and what doesn't exist |
| [04 — Contrato da API](docs/04-API-CONTRATO.md) | Endpoints and response shapes |
| [05 — Consumo da API do TMDB](docs/05-SINCRONIZACAO-TMDB.md) | Rate limits, exact counts past the cap, scheduled jobs |
| [06 — Páginas e UX](docs/06-PAGINAS-E-UX.md) | Page inventory and required states |
| [07 — i18n](docs/07-I18N.md) | Locale detection, content vs UI, formatting |
| [08 — Roadmap](docs/08-ROADMAP.md) | Phases with verifiable exit criteria |
| [09 — Convenções](docs/09-CONVENCOES.md) | Naming, testing, commits |
| [10 — Frontend UI](docs/10-FRONTEND-UI.md) | Components, animation, charts, map |
| [11 — Operação](docs/11-OPERACAO.md) | Publicação na EC2, configuração privada, healthchecks e rollback |
| [ADRs](docs/adr/) | Architectural decisions, including rejected ones |

---

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.

[The Movie Database](https://www.themoviedb.org)

Where-to-watch data is provided by [JustWatch](https://www.justwatch.com), via TMDB.
