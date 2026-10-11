# Filmetriks — Instruções para agentes

Plataforma de **movie discovery + analytics**. O produto não é um catálogo nem um clone de IMDb: o valor está na camada de regra de negócio própria (score composto explicável, engine de similaridade, agregações analíticas) construída sobre dados do TMDB.

Não há banco de dados. Todo dado vem da API do TMDB, lido pela API própria (`apps/api`), medido contra uma referência estatística recalculada todo dia e entregue ao frontend pronto para renderizar ([ADR 0008](docs/adr/0008-somente-api-sem-banco.md)).

Tagline: *data-driven movie discovery and analytics*.

---

## Regras duras

Estas regras não são preferências. Violar qualquer uma delas é bug, não escolha de estilo.

1. **O frontend nunca chama a API do TMDB.** Toda leitura de dado passa pela API própria (`apps/api`), e a chave do TMDB nunca chega ao navegador. Única exceção: imagens de `image.tmdb.org`, consumidas direto via `next/image`.
2. **O Filmetriks Score só muda por [`docs/02-REGRAS-DE-NEGOCIO.md`](docs/02-REGRAS-DE-NEGOCIO.md).** Pesos, fórmulas, limiares e a construção da referência estatística vivem naquele documento. Mudou o cálculo no código sem atualizar o doc? Errado. Mudou o doc sem atualizar o código? Também errado.
3. **Documentação em PT-BR. Código em inglês.** Identificadores, comentários de código, mensagens de commit, chaves de cache e de i18n: inglês. Tudo dentro de `docs/`: português.
4. **Não existe autenticação neste projeto.** Sem login, sem sessão, sem conta, sem guard. Recomendações são stateless. Ver [ADR 0003](docs/adr/0003-sem-autenticacao.md).
5. **Não existe Redis neste projeto.** Cache é in-memory no NestJS (LRU configurável: padrão 1.000 entradas, EC2 500, teto 5.000) + `Cache-Control` + `revalidate` do Next. Ver [ADR 0002](docs/adr/0002-sem-redis-no-mvp.md).
6. **Nenhum dado exibido pode ser fabricado.** O TMDB não tem nota de crítica nem nota de audiência separada. Não invente eixo, não rotule voto de usuário como crítica, não preencha campo vazio com estimativa. Ver [ADR 0004](docs/adr/0004-sem-nota-de-critica.md).
7. **A atribuição do TMDB é obrigatória e não pode ser removida.** Texto exato: *"This product uses the TMDB API but is not endorsed or certified by TMDB."* Fica no rodapé da aplicação e no README. Onde aparecer "onde assistir", a fonte JustWatch também é atribuída.
8. **Não existe banco de dados.** Sem Postgres, ORM, migration, job de sincronização, snapshot ou cópia do catálogo em disco. Toda leitura é chamada ao TMDB feita pela API própria; em memória ficam só a referência estatística do dia e o cache LRU. Ver [ADR 0008](docs/adr/0008-somente-api-sem-banco.md).
9. **Séries de TV estão fora de escopo.** Só filmes.
10. **Toda página nova nasce bilíngue.** EN e pt-BR desde o primeiro commit da página, nunca como retrofit.
11. **Nenhum componente pago é instalado sem autorização explícita do usuário no chat**, mesmo vindo de uma fonte aprovada. React Bits e Skiper UI têm catálogo gratuito e catálogo pago misturados — checar a tag antes de copiar. Ver [ADR 0007](docs/adr/0007-fontes-de-componentes-ui.md).
12. **Nunca CSS solto ou Bootstrap.** Tailwind + shadcn/ui. Ver [`10-FRONTEND-UI.md`](docs/10-FRONTEND-UI.md).
13. **O frontend só consome a API própria: não agrega, não calcula, não ordena dado.** A API entrega pronto para renderizar — pontos de curva, décadas, faixas do mapa, nomes localizados e ordenados, comparação alinhada. Formatar número e data com `Intl` é apresentação e fica no frontend; somar, contar, ordenar, cortar por limiar ou interpolar é dado e fica na API. Ver [ADR 0008](docs/adr/0008-somente-api-sem-banco.md).

---

## Quando ler cada documento

| Você vai... | Leia antes |
|---|---|
| Entender o produto ou justificar uma decisão de escopo | [`00-VISAO.md`](docs/00-VISAO.md) |
| Adicionar serviço, mudar fluxo de dado, decidir onde algo mora | [`01-ARQUITETURA.md`](docs/01-ARQUITETURA.md) |
| Tocar em score, referência estatística, similaridade, recomendação ou elegibilidade | [`02-REGRAS-DE-NEGOCIO.md`](docs/02-REGRAS-DE-NEGOCIO.md) |
| Mudar a forma de `MovieRecord` ou da referência, ou um TTL de cache | [`03-MODELO-DE-DADOS.md`](docs/03-MODELO-DE-DADOS.md) |
| Criar ou alterar endpoint | [`04-API-CONTRATO.md`](docs/04-API-CONTRATO.md) |
| Mexer no cliente TMDB, num job agendado ou numa contagem do `/discover` | [`05-SINCRONIZACAO-TMDB.md`](docs/05-SINCRONIZACAO-TMDB.md) |
| Construir ou alterar página | [`06-PAGINAS-E-UX.md`](docs/06-PAGINAS-E-UX.md) e [`design.md`](docs/design.md) |
| Adicionar animação, copiar componente de terceiro, decidir motor de animação | [`10-FRONTEND-UI.md`](docs/10-FRONTEND-UI.md) |
| Adicionar texto visível ao usuário | [`07-I18N.md`](docs/07-I18N.md) |
| Saber o que vem depois ou se algo está em escopo | [`08-ROADMAP.md`](docs/08-ROADMAP.md) |
| Nomear arquivo, escrever teste, fazer commit | [`09-CONVENCOES.md`](docs/09-CONVENCOES.md) |

Decisões arquiteturais e o que foi **rejeitado com motivo** estão em [`docs/adr/`](docs/adr/). Antes de propor banco de dados, Redis, auth, embeddings, ML ou espelhamento do TMDB: leia os ADRs. Essas ideias já foram avaliadas e recusadas.

---

## Stack

Versões fixadas (exatas, sem `^`). Confira `package.json` antes de assumir API de biblioteca.

| Camada | Escolha |
|---|---|
| Monorepo | pnpm 9 workspaces · Node 24 (imagens `node:24-alpine`) |
| Backend | NestJS 11 · `@nestjs/schedule` · `@nestjs/cache-manager` sobre Keyv com store LRU próprio · `p-limit` 3.1.0 |
| Frontend | Next.js 16.4.0 (App Router) · React 19.3.0 · Tailwind 4.3.3 · TanStack Query 5.104.1 · next-intl 4.14.9 · next-themes |
| Primitivos de UI | shadcn/ui — CLI 4.21.4, preset `base-nova` sobre `@base-ui/react` 1.8.0 · `cn` 0.4.0 (o merge de classes do próprio shadcn) |
| Animação | `motion` 14.0.0 (`motion/react`) · GSAP — ver [`10-FRONTEND-UI.md`](docs/10-FRONTEND-UI.md) |
| Componentes visuais | React Bits (primária) · Originkit (secundária) · Skiper UI (só tag `Free`) — nunca instalar tier pago sem autorização |
| Gráficos | Recharts 3.10.1 |
| Mapa | SVG pré-projetado no build por `pnpm --filter web map:build` (`apps/web/scripts/build-world-map.mjs` → `apps/web/src/data/world-map.json`, versionado); `d3-geo`, `topojson-client`, `topojson-simplify`, `world-atlas` e `i18n-iso-countries` só em `devDependencies` |
| Linguagem | TypeScript 5.9 |
| Testes | Vitest 4.1 |
| Infra | Docker Compose (api + web) |
| Contratos | Zod 4.6.5 em `packages/shared`, consumido pelos dois apps |

Armadilhas de versão que já custaram tempo neste repo:

- **Next 16 tem breaking changes** em relação ao 15. A 16.4.0 instalada traz cópia local da documentação em `apps/web/node_modules/next/dist/docs/` (`01-app`, `02-pages`, `03-architecture`) — consulte-a antes de escrever código de App Router, e o [guia oficial de upgrade](https://nextjs.org/docs/app/guides/upgrading/version-16) em caso de dúvida. A versão anterior não trazia essa pasta: não assuma que ela sobrevive a um upgrade.
- **`middleware.ts` virou `proxy.ts`.** Não é aditivo — o arquivo antigo simplesmente não roda mais. Roda só em runtime Node.js (edge não é suportado). Export nomeado precisa se chamar `proxy`; `apps/web/src/proxy.ts` usa export default (`createMiddleware(routing)` do next-intl), e o build lista `ƒ Proxy (Middleware)`.
- **`getRequestConfig({ locale })` do next-intl pode vir vazio em `apps/web/src/i18n/request.ts`, mesmo com a URL, o `<html lang>` e o `params.locale` da página todos corretos.** Sintoma traiçoeiro: UI inteira em inglês na rota `/pt-BR`, sem erro. Causa: `next/root-params` é novo (Next 16.3.0) e essa combinação exige ler o locale por ele, não só pelo parâmetro do callback — `request.ts` faz `locale ?? (await rootLocale())`. Confirmado testando no browser, não por leitura de doc.
- **TypeScript é 5.9, não 7,** deliberadamente. O NestJS depende de `experimentalDecorators` e `emitDecoratorMetadata`; o compilador nativo do TS 7 é recente demais para valer o risco num projeto que não ganha nada com ele. Não faça upgrade sem ADR.
- **`p-limit` é 3.1.0, não a versão mais nova.** A partir da 4.x o pacote é ESM puro (`"type": "module"`) e quebra no `require()` do `apps/api`, que compila para CommonJS (o NestJS depende de `experimentalDecorators`/`emitDecoratorMetadata`, que não funcionam bem sob ESM puro ainda). A 3.1.0 é a última major sem `"type": "module"`. Confirme com `npm view p-limit@X type` antes de mexer nessa versão.
- **`<Bar>` do Recharts precisa de `isAnimationActive={false}` neste projeto.** Sem isso, toda barra renderiza com altura ~0 — não um crash, só um gráfico vazio com eixos e grid normais, fácil de não notar num `pnpm build` ou num screenshot rápido. Causa: a animação de entrada (crescer de 0 até o valor real) nunca avança do primeiro frame neste ambiente de dev/preview; reproduzido tanto em 2.15.4 quanto em 3.10.1, com o exemplo oficial mínimo da lib. Todo `<Bar>` novo precisa da flag. Descoberto inspecionando o DOM (`document.querySelectorAll('.recharts-bar-rectangle path')`), não pela tela — um `<g>` vazio no lugar do `<path>` era o sintoma real.
- **O `/discover/movie` do TMDB devolve `total_results` = 20.001 para qualquer consulta com mais de 20.000 filmes.** Acima disso o número é um piso, não uma contagem. Verificado em 2026-10-08: sem filtro, `with_origin_country=US`/`BR`/`JP`, todo ano desde 2012 e cada metade de 2023 voltaram exatamente 20.001 — as séries globais ficaram uma linha reta em 20.001 desde 2012 sem ninguém notar. Toda contagem passa pelo `DiscoverCounter` (`apps/api/src/tmdb/discover-counter.ts`), que divide o intervalo de `primary_release_date` até cada fatia ficar abaixo do teto e soma. Consulta sem filtro de data contada por fatias perde os filmes sem data: `datedOnly: true`, e a UI diz isso.
- **O Keyv serializa em JSON por padrão** — um `Date` em cache volta como string no cache hit, sem erro. `inMemoryKeyv` (`apps/api/src/common/bounded-lru-store.ts`) desliga a serialização (`serialize`/`deserialize: undefined`); pego por teste em `bounded-lru-store.spec.ts`. Qualquer store novo precisa manter isso.
- **`append_to_response=movie_credits` devolve o bloco sem `id`** — o endpoint avulso `/person/{id}/movie_credits` tem. Com `id` obrigatório no schema, toda página de pessoa respondeu 503 na primeira execução contra a API real (2026-10-08). O campo é opcional em `tmdb.types.ts`, com teste de regressão em `tmdb.types.spec.ts`. Lição geral: bloco anexado não é idêntico ao endpoint avulso — valide contra a forma real.
- **O cache em disco do Turbopack, em `apps/web/.next`, pode entrar em pânico depois de muitos hot reloads** — erro `inner_of_upper_lost_followers … TaskId` no `pnpm dev`, e a web para de compilar. Não é bug do código: `rm -rf apps/web/.next` e subir o dev de novo resolve (visto em 2026-10-10).
- **`next-themes` 0.4.6 + React 19 loga "Encountered a script tag while rendering React component"** quando o layout `[locale]` re-renderiza no cliente — ao trocar de idioma. O script de tema precisa rodar do HTML do servidor, antes do primeiro paint; no cliente ele já rodou. Corrigido em `apps/web/src/components/theme-provider.tsx` passando `scriptProps={{ type: 'application/json' }}` só no cliente (`typeof window !== 'undefined'`): o script vira dado, e o `suppressHydrationWarning` do `next-themes` cobre a diferença de `type` entre servidor e cliente.

---

## Estrutura

```
apps/api/         NestJS — cliente TMDB, referência diária, score, similaridade, recomendação, analytics
apps/web/         Next.js — App Router com [locale]; só renderiza o que a API entrega
packages/shared/  schemas Zod (fonte única de contrato)
docs/             documentação (PT-BR)
docs/adr/         decisões arquiteturais, incluindo as rejeitadas
```

---

## Comandos

```bash
cp .env.example .env                # preencha TMDB_ACCESS_TOKEN (ou TMDB_API_KEY)
pnpm install
pnpm --filter shared build          # a API e a web importam de packages/shared
pnpm dev                            # api :3001 · web :3000
```

```bash
pnpm lint && pnpm typecheck && pnpm test
```

```bash
docker compose up --build           # api + web; não há banco
```

Referência e séries são calculadas sob demanda. `TMDB_REFERENCE_WARMUP_ENABLED=true` aquece só a referência em segundo plano após abrir HTTP e às 08:30 UTC; fica habilitado na EC2. `TMDB_WARMUP_ENABLED=true` aquece também as séries; fica desabilitado na EC2 compartilhada. Os dois flags são `false` por padrão. Sem chave do TMDB a API sobe, mas toda rota de dado responde `503 tmdb-unavailable`. Os healthchecks locais não chamam o TMDB.

Sobra da era com banco: o volume Docker `filmetriks_postgres-data` pode ainda existir na máquina. Apagar é decisão do usuário — `docker volume rm filmetriks_postgres-data`. O projeto como era antes da virada está em `.archive/pre-api-only-2026-10-08.tar.gz` (ignorado pelo `.gitignore`; cópia histórica anterior ao primeiro commit).

---

## O que exige atualizar documentação junto

Mudança de código que **não** pode ser mergeada sem o doc correspondente atualizado no mesmo commit:

- fórmula, peso ou limiar de score, ou a construção da referência estatística → `02-REGRAS-DE-NEGOCIO.md`
- pesos, features ou fontes de candidatos de similaridade → `02-REGRAS-DE-NEGOCIO.md`
- estrutura de `MovieRecord` ou `Reference`, ou TTL de cache → `03-MODELO-DE-DADOS.md`
- qualquer endpoint novo ou alterado → `04-API-CONTRATO.md`
- cliente TMDB, job agendado ou contagem do `/discover` → `05-SINCRONIZACAO-TMDB.md`
- página nova ou estado novo de página → `06-PAGINAS-E-UX.md`
- decisão de adotar ou rejeitar uma tecnologia → novo ADR em `docs/adr/`

---

## Variáveis de ambiente

Ver `.env.example`. A única credencial necessária é `TMDB_ACCESS_TOKEN` (v4 Bearer, preferida) ou `TMDB_API_KEY` (v3). `WEB_ORIGIN` (padrão `http://localhost:3000`) é a origem que a API libera no CORS (`apps/api/src/main.ts`) — o browser chama a API na busca, no painel do mapa e na troca de região. Não existe `DATABASE_URL`. Lista completa em [`05-SINCRONIZACAO-TMDB.md`](docs/05-SINCRONIZACAO-TMDB.md#variáveis-de-ambiente). Nunca commite `.env`.

## Publicação

Repositório privado: `KainanAugusto/Filmetriks`. Produção: `https://kainan.site/portfolio/filmetriks/`. Builds amd64 ocorrem no Mac; não na EC2. Antes de alterar infraestrutura, leia [`docs/11-OPERACAO.md`](docs/11-OPERACAO.md).
