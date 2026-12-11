# 09 — Convenções

## Idioma

**Documentação em PT-BR. Código em inglês.**

| Em inglês | Em português |
|---|---|
| Identificadores, tipos, funções | Tudo dentro de `docs/` |
| Chaves de cache e de i18n | Comentários que explicam *decisão de negócio* |
| Rotas de API e nomes de campo | — |
| Mensagens de commit | — |
| Comentários que explicam *código* | — |

Um comentário no código que explica por que uma regra de negócio existe pode ser em português, com link para o doc. Um comentário que explica o que uma linha faz é em inglês — ou, de preferência, não existe.

---

## Estrutura

```
apps/api/src/
├── tmdb/             cliente (único ponto que fala com api.themoviedb.org) · RateGate
│                     · DiscoverCounter · schemas Zod das respostas do TMDB
├── reference/        referência estatística diária: reference.math (pura)
│                     · reference.service · scoring (pura)
├── intelligence/
│   ├── score/        score.calculator (pura) — Regras 1, 4 e 5
│   ├── similarity/   similarity.calculator (pura) — Regra 2
│   └── constants.ts  espelhado em 02
├── movies/           controller · service · movie-record (pura) · movie-records.service
│                     · similarity.service · extras.mapper (pura)
├── people/           controller · service · career-stats.calculator (pura)
├── analytics/        controller · service · global-series (pura)
├── recommendations/  controller · service · recommendation.aggregator (pura) — Regra 3
├── genres/           lista de gêneros por locale
├── health/
└── common/           ProblemDetails (RFC 7807) · filtro global · ZodValidationPipe · BoundedLruStore

apps/web/src/
├── app/[locale]/     rotas
├── components/
│   ├── ui/           shadcn — não editar à mão, regerar
│   ├── effects/      peças de React Bits/Originkit/Skiper UI, com comentário de proveniência
│   └── ...           componentes do domínio
├── i18n/             routing · request · navigation
├── lib/              cliente de api (server e browser) · formatadores · utils (cn)
└── proxy.ts          negociação de locale (Next 16)

apps/web/messages/    en-US.json · pt-BR.json

packages/shared/src/
└── schemas/          Zod por recurso, com os tipos derivados via z.infer no mesmo arquivo
```

Módulo do NestJS por recurso, não por camada. `movies/` contém controller, service e mappers juntos — não existem pastas `controllers/`, `services/` na raiz.

---

## Nomenclatura

| O que | Padrão | Exemplo |
|---|---|---|
| Arquivo TS (api) | `kebab-case.tipo.ts` | `score.calculator.ts`, `movies.service.ts` |
| Componente React (arquivo) | `kebab-case.tsx` | `movie-card.tsx`, `out-of-competition.tsx` |
| Componente React (símbolo) | `PascalCase` | `MovieCard` |
| Hook (arquivo / símbolo) | `use-kebab-case.ts` / `use` + `camelCase` | `use-debounced-value.ts` / `useDebouncedValue` |
| Campo de API | `camelCase` | `filmetriksScore` |
| Constante | `SCREAMING_SNAKE` | `ELIGIBILITY_MIN_VOTE_COUNT` |
| Chave de cache | `recurso:parte:parte` | `movie-record:157336`, `analytics:countries` |
| Chave de i18n | `namespace.subnamespace.chave` | `movie.score.provisional` |

O TMDB responde em `snake_case`; a conversão para `camelCase` acontece nos mappers (`movie-record.ts`, `scoring.ts`, `extras.mapper.ts`, os services). `snake_case` não vaza para a resposta da API.

---

## TypeScript

- `strict: true`. Sem `any`. `unknown` + narrowing quando o tipo é genuinamente desconhecido.
- Sem `as` para calar o compilador. `as` só em type guard legítimo ou narrowing de literal.
- Toda entrada externa (TMDB, request HTTP) passa por Zod antes de ser usada. Resposta de API de terceiro **não** é tipo confiável — é `unknown` até validar.
- Tipos derivados de schema: `type Movie = z.infer<typeof movieSchema>`. Não escrever tipo e schema separados.

---

## Regra de negócio no código

As funções de cálculo são **puras**: entrada → saída, sem I/O, sem rede, sem ler o relógio por conta própria (`now` entra como parâmetro com padrão no relógio real, para teste determinístico). Vivem em `intelligence/`, `reference/reference.math.ts`, `reference/scoring.ts`, `recommendations/recommendation.aggregator.ts`, `people/career-stats.calculator.ts`, `analytics/global-series.ts`, `movies/movie-record.ts`, `movies/extras.mapper.ts` e `movies/compare-leaders.ts`.

```ts
// certo — testável, reproduzível
function calculateScore(input: ScoreInput, ctx: ScoreContext, now?: Date): ScoreBreakdown

// errado — não testável sem rede, não reproduzível
async function calculateScore(movieId: number): Promise<number>
```

Buscar dado é do service. Calcular é da função pura. Não há persistência.

Todo peso e limiar sai de `intelligence/constants.ts`, espelhado em [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#constantes-do-sistema). Número mágico em meio a cálculo é bug.

E o cálculo é da API, nunca do frontend: o browser recebe o dado pronto para renderizar ([ADR 0008](adr/0008-somente-api-sem-banco.md)).

---

## Testes

Vitest. Em `apps/api`, `vitest run` — ausência de teste falha. Em `apps/web` e `packages/shared`, `--passWithNoTests`.

**Obrigatório:** as funções puras de regra de negócio — `score.calculator`, `reference.math`, `discover-counter`, `similarity.calculator` e `recommendation.aggregator` —, com os casos de borda listados em [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#testes-obrigatórios). Teste é barato e o retorno é travar a regra contra regressão.

**Recomendado:** mappers (`movie-record`, `extras.mapper`) · `career-stats.calculator` · `global-series` · `bounded-lru-store` · integração de service via `@nestjs/testing` (`people.service.spec.ts`).

**Não é objetivo:** cobertura ampla de e2e, teste de componente visual, percentual de cobertura como meta. Cobertura alta em código sem lógica é ruído.

**Fixture é dado real do TMDB**, salvo em `__fixtures__/` e passado pelo schema de produção — ex.: `apps/api/src/movies/__fixtures__/interstellar-extras.json`. Mock escrito à mão divergindo do shape real é a forma mais comum de teste verde com produção quebrada, e já aconteceu aqui: o teste de integração de pessoas mockava o cliente **depois** do parse, então nunca exercitou o schema — e toda página de pessoa respondia 503 contra a API real (2026-10-08). Toda forma real do TMDB que quebrou um schema vira teste de regressão em `tmdb.types.spec.ts`.

---

## Commits

Conventional Commits, em inglês:

```
feat(api): add bayesian prior to quality component
fix(web): format score with locale decimal separator
docs: update score weights in business rules
chore(deps): bump next to 16.4.0
```

Escopos: `api`, `web`, `shared`, `docs`, `infra`.

**Mudança de regra de negócio e o doc correspondente vão no mesmo commit.** Código e `docs/` divergindo é o modo de falha mais caro deste projeto — é o que faz o próximo agente implementar em cima de especificação errada. Regra geral: se a mudança altera comportamento descrito em algum documento deste diretório, o documento muda junto.

---

## Erros

Backend: exceção do NestJS + filtro global que serializa em RFC 7807 (`ProblemDetailsFilter`). Nunca `throw new Error('...')` cru num controller. Toda chamada ao TMDB que pode falhar vira `tmdb-unavailable` (503) ou o `*-not-found` (404) correspondente — um `Promise.all` com uma perna sem tratamento devolve `500 internal-error` em vez do 503, bug já visto na Fase 4.

Frontend: TanStack Query com `retry: 2` e error boundary por rota. Erro visível ao usuário sempre passa por i18n — nunca a mensagem crua da API.

---

## O que não fazer

- Chamar `api.themoviedb.org` fora de `tmdb/`.
- Ler `total_results` do `/discover` sem passar pelo `DiscoverCounter` — acima de 20.000 o número é um piso, não uma contagem.
- Agregar, contar, ordenar, faixar ou interpolar dado no frontend — a API entrega pronto.
- Adicionar banco, ORM, migration ou job de espelhamento ([ADR 0008](adr/0008-somente-api-sem-banco.md)).
- Guardar no cache o payload cru do TMDB — guarde a forma compacta.
- Adicionar dependência sem ADR quando ela muda arquitetura.
- Editar arquivo em `components/ui/` à mão — é gerado pelo shadcn, regerar.
- Texto visível hardcoded em componente.
- Formatar número ou data sem `Intl`.
- Preencher campo faltante com valor derivado e exibir como se fosse real.
- CSS hand-rolled solto ou Bootstrap — Tailwind + shadcn/ui. Ver [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md).
- Copiar componente de React Bits/Skiper UI sem checar se é gratuito, ou instalar um pago sem autorização explícita no chat.
- Componente copiado de terceiro sem o comentário de proveniência no topo do arquivo.

---

## Auditoria de dependências

Antes de publicar, executar `pnpm audit --prod` e os checks do projeto. Ferramentas de geração, como a CLI `shadcn`, ficam em `devDependencies`; não são usadas pelo servidor nem pelo browser.

O `package.json` raiz fixa quatro transitivas por `pnpm.overrides`, mantendo as mesmas majors da stack. As versões corrigem os alertas de produção encontrados em 10/10/2026:

| Pacote | Versão fixada | Correção documentada |
|---|---|---|
| `qs` | 6.16.0 | [Limites de parsing de arrays](https://github.com/ljharb/qs/security/advisories/GHSA-x5fp-wj9c-mxmx) |
| `multer` | 2.4.0 | [Limpeza de uploads abortados](https://github.com/expressjs/multer/security/advisories/GHSA-3pph-fpjx-jg34) |
| `proxy-addr` | 2.0.8 | [Validação de sub-redes IPv6 confiáveis](https://github.com/jshttp/proxy-addr/security/advisories/GHSA-jqcg-44mw-7w3h) |
| `source-map-js` | 1.2.2 | [Validação de offsets em source maps](https://github.com/7rulnik/source-map-js/releases/tag/v1.2.2) |

Resultado naquela data: `pnpm audit --prod` sem alertas. A auditoria incluindo ferramentas de desenvolvimento ainda aponta alertas transitivos; isso não é uma alegação de ausência de vulnerabilidades em toda a árvore. Reavaliar e remover um override quando o pacote que o introduz já resolver a versão corrigida.
