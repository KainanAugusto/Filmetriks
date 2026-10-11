# 10 — UI, animação e componentes

Decisão registrada em [ADR 0007](adr/0007-fontes-de-componentes-ui.md). Este documento é a referência técnica prática: o que está instalado, de onde copiar, e as regras de uso.

O frontend só renderiza o que a API entrega pronto (regra dura 13 do [`CLAUDE.md`](../CLAUDE.md)): componente formata e diagrama, nunca agrega, ordena ou interpola. Isso vale em dobro para gráfico e mapa, onde a tentação de "só somar aqui" é maior.

---

## Princípio

Animação existe para servir o assunto, não para decorar. O próprio React Bits — uma das fontes aprovadas — documenta isso na própria página de instalação: *"usar mais de 2-3 componentes [animados] numa página não é recomendado, pode sobrecarregar a página com animações."* Gaste a ousadia num lugar só.

Concretamente: cada página tem no máximo **um** elemento de assinatura fortemente animado (um background, uma entrada de texto, uma transição). O resto usa `motion` de forma discreta — fade, leve deslocamento, hover. Se duas coisas na tela estão competindo por atenção animada, uma delas sai.

Toda animação orquestrada respeita `prefers-reduced-motion`. Já há uma base disso em `apps/web/src/app/globals.css` desde a Fase 0; qualquer animação nova de `motion` ou GSAP precisa checar a preferência também no JS (`useReducedMotion()` do `motion`, `matchMedia` do GSAP) — a media query no CSS não alcança animação disparada por JavaScript.

---

## Base obrigatória

| Peça | Versão | Papel |
|---|---|---|
| **Tailwind CSS** | 4.3.3 | motor de utilitário. Nunca CSS solto, nunca Bootstrap |
| **shadcn/ui** | CLI 4.21.4, preset `base-nova` | todo primitivo de interface — botão, diálogo, input, tabela, card. Obrigatório, sempre gratuito |
| **`@base-ui/react`** | 1.8.0 | motor headless por baixo dos componentes do preset `base-nova` |
| **`cn`** | 0.4.0 | o merge de classes do próprio shadcn ([github.com/shadcn-ui/cn](https://github.com/shadcn-ui/cn)): `clsx` + `tailwind-merge` compilados num pacote só. Reexportado por `apps/web/src/lib/utils.ts` — não há `clsx` nem `tailwind-merge` no `package.json` |
| **`tw-animate-css`** | 1.4.0 | substituiu `tailwindcss-animate` (descontinuado). Usado pelo shadcn para as animações de abrir/fechar de primitivos (dialog, dropdown) |
| **`next-themes`** | 0.4.6 | tema claro/escuro. O padrão e o toggle visível são decisão do [`design.md`](design.md) |

Componentes do shadcn vivem em `apps/web/src/components/ui/` e **não são editados à mão** — regenerar via CLI quando precisar mudar.

**Instalados hoje (22):** `badge`, `button`, `card`, `command`, `dialog`, `dropdown-menu`, `empty`, `input`, `input-group`, `kbd`, `popover`, `scroll-area`, `select`, `separator`, `sheet`, `skeleton`, `table`, `tabs`, `textarea`, `toggle`, `toggle-group`, `tooltip`. Antes de escrever um primitivo, confira se ele já não está aqui.

---

## Motor de animação

**`motion` 14.0.0** (pacote `motion`, import de `motion/react` — não `framer-motion`, que é o nome legado do mesmo projeto após o rebrand). Para animação orientada a componente: hover, entrada em viewport, transição de layout, orquestração de página, progresso de scroll.

```tsx
import { motion, useReducedMotion } from 'motion/react';
```

**GSAP 3.15.0** — gratuito por completo desde abril de 2025, incluindo os plugins que antes eram pagos (`ScrollTrigger`, `SplitText`, `MorphSVG`, `DrawSVG`). Para animação de texto, scroll-driven e timelines complexas. Vários componentes do React Bits dependem dele diretamente (ex.: `SplitText` pede `gsap` como peer dependency, não embutido).

Os dois estão instalados com versão exata. Upgrade de major é decisão consciente: confira o changelog antes — as APIs mudam rápido.

**Regra:** nunca as duas resolvendo o mesmo problema na mesma página. `motion` para interação de componente; GSAP para orquestração de scroll e texto.

---

## Gráficos — Recharts 3.10.1

O gráfico recebe pontos prontos da API — `curves` da página de score, `ratingHistogram` da home, `years`/`decades`, `careerPoints` — e só desenha. Nenhum gráfico agrega, ordena ou interpola no componente.

O Recharts desenha só as colunas por ano e por década de `/analytics` (`components/charts/column-chart.tsx`). A curva da home (`charts/rating-distribution.tsx`), as curvas da página de score (`score/quality-chart.tsx`, `score/cdf-chart.tsx`) e o gráfico de carreira (`person/career-chart.tsx`) são SVG próprio; as barras horizontais (`charts/bar-list.tsx`) são HTML, para o rótulo quebrar linha no celular.

**SVG na largura real.** Os SVG próprios desenham com o `viewBox` igual à largura medida do contêiner — `useElementWidth` (`apps/web/src/hooks/use-element-width.ts`), um `ResizeObserver` —, então um rótulo de 12 px continua com 12 px no celular, em vez de encolher junto com um `viewBox` fixo. No render do servidor e no primeiro paint vale uma largura de reserva.

**Todo `<Bar>` leva `isAnimationActive={false}`.** Sem isso, a barra renderiza com altura ~0 neste ambiente — eixos e grid normais, nenhum erro, nenhum aviso de build. Detalhes e como diagnosticar na armadilha de versão do [`CLAUDE.md`](../CLAUDE.md).

Todo gráfico carrega rótulo de origem (`tmdb-global` / `tmdb-eligible`) e uma tabela equivalente com os mesmos números ([`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md)).

---

## Mapa — SVG pré-projetado no build

A geometria do mundo não muda entre visitas, então não é calculada no browser. Os caminhos SVG de cada país são **projetados uma vez, no build**, e entram na página como SVG estático. O browser só pinta cada país com o `bucket` que a API calculou.

| Pacote | Versão | Papel no build |
|---|---|---|
| `world-atlas` | 2.0.2 | fronteiras dos países (TopoJSON, Natural Earth 50m) |
| `topojson-simplify` | 3.0.3 | simplificação da geometria: fica ~12% dos vértices, os mais significativos — sobra a 960 px, a uma fração dos bytes |
| `topojson-client` | 3.1.0 | TopoJSON → GeoJSON |
| `d3-geo` | 3.1.1 | projeção Equal Earth (área igual) com 960 de largura e geração do `d` de cada `<path>` |
| `i18n-iso-countries` | 7.14.0 | id numérico ISO 3166-1 do `world-atlas` → código alfa-2 que a API usa |

Os cinco são **só `devDependencies`**: zero runtime de geo no browser, zero KB de projeção no bundle. Quem os usa é `apps/web/scripts/build-world-map.mjs`, rodado à mão com `pnpm --filter web map:build` depois de atualizar o `world-atlas`; a saída, `apps/web/src/data/world-map.json` (234 países, sem a Antártida, ~169 KB), é versionada. País com menos de 6 px² também ganha um ponto (`dot`), para o clique alcançá-lo. Trocar de projeção ou de resolução é regerar o arquivo, não mudar código de tela.

O SVG é renderizado no servidor (`components/map/world-map-svg.tsx`); a camada de cliente (`map-explorer.tsx`) só cuida de hover, seleção, seletor com busca e painel ([`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md#map--mapa-mundial)).

Escala de cor e "sem dado ≠ zero": [`design.md`](design.md) e [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md#map--mapa-mundial).

---

## Fontes de componente

Ordem de preferência. Detalhes de licenciamento e o porquê em [ADR 0007](adr/0007-fontes-de-componentes-ui.md).

### 1. shadcn/ui — primitivos

O CLI está fixado no `package.json` da web (`shadcn` 4.21.4); use a versão fixada, não `@latest`, para não trocar de preset sem perceber:

```bash
pnpm --filter web exec shadcn add button
```

Sempre gratuito. Sempre a primeira opção para o que é estrutural (formulário, navegação, overlay). CLIs mudam de flag em semanas: confira `shadcn --help` antes de assumir uma opção.

Inicializado com o preset `base-nova` (`components.json`: `"style": "base-nova"`, `"baseColor": "neutral"`). Esse preset usa **Base UI** (`@base-ui/react`, mantido pelo MUI) como motor de primitivos headless por baixo dos componentes — não Radix. Só importa se algum componente precisar de customização avançada direto no primitivo; para uso normal do catálogo shadcn, transparente.

### 2. React Bits — peças visuais/animadas (fonte primária)

[reactbits.dev](https://reactbits.dev). Categorias relevantes ao projeto: *Text Animations* (títulos de página, números do score), *Backgrounds* (hero da home, hero de filme), *Animations* (hover em card de filme, reveal de seção), *Components* (carrossel, galeria).

Instalação: manual (copiar da aba Code do site, variante TS + Tailwind) ou CLI própria do site. **Usar apenas o catálogo gratuito.** O catálogo "Pro" (134 componentes extras) é pago — nunca instalar sem autorização explícita no chat.

Cada componente lista suas próprias dependências na aba Code (por exemplo, `SplitText` pede `gsap`). Instalar só o que o componente específico pede, não a lib inteira de uma vez.

Em uso: `components/effects/scroll-expand.tsx` (*Scroll Expand*, hero da página de filme).

### 3. Originkit — peças visuais/animadas (fonte secundária)

[originkit.dev](https://originkit.dev). Copy-paste, gratuito, feito para React/Next/Tailwind. É beta — a licença pode mudar no site, mas isso não afeta código já copiado para o repo (é isso que o registro de proveniência abaixo garante rastrear).

### 4. Skiper UI — usar com cuidado

[skiper-ui.com](https://skiper-ui.com). Instala via CLI compatível com shadcn:

```bash
pnpm --filter web exec shadcn add "https://skiper-ui.com/r/skiper-NN.json"
```

**Cada componente da listagem em skiper-ui.com/components vem marcado `Free Component` ou `Premium Component`.** Antes de instalar qualquer um, checar a tag na página do componente. `Premium Component` custa $129 (lifetime) ou $549 (com Figma) — nunca instalar sem autorização explícita do usuário no chat, mesmo que pareça a peça perfeita para a página.

### Three.js / React Three Fiber — aprovado, não instalado

Versões vetadas quando a decisão foi tomada, para React 19.2 / Next 16 — o projeto hoje está em React 19.3.0, então **revetar antes de instalar**:

```
three                        0.185.x
@react-three/fiber           9.7.x   (v9 é o release que pareia com React 19)
@react-three/drei            10.7.x  (React 19 só ficou estável a partir de 10.0.0 — versões 9.x têm bug conhecido em MeshPortalMaterial/RenderTexture)
```

Não instalado porque não há página que o justifique. O mapa, que era candidato natural (um globo), foi decidido como choropleth plano em SVG estático — acima. Resta a ideia de uma constelação interativa de filmes similares.

---

## Proveniência

Todo componente copiado de React Bits, Originkit ou Skiper UI leva um comentário de uma linha no topo do arquivo:

```tsx
// Source: reactbits.dev/text-animations/split-text — free tier — copied 2026-08-17
```

Isso é o que torna auditável que nada pago entrou sem autorização, e permite achar rápido de onde puxar uma atualização se o componente dessincronizar da fonte.

---

## Estrutura de pastas

Estende a estrutura de [`09-CONVENCOES.md`](09-CONVENCOES.md):

```
apps/web/src/components/
├── ui/       shadcn — gerado via CLI, não editar à mão
├── effects/  peças copiadas de React Bits / Originkit / Skiper UI, com comentário de proveniência
└── ...       componentes de domínio (movie/, score/, charts/, layout/, discover/...)
```

`effects/` existe porque essas peças têm uma regra própria (proveniência, licença, "no máximo uma por página") que não se aplica a `ui/` (sempre gratuito, sem restrição de uso) nem aos componentes de domínio (código nosso, sem proveniência externa).

---

## O que design.md decide, o que este documento decide

Este documento fixa **o menu técnico e as restrições de custo/licença**. [`design.md`](design.md) decide **qual** peça desse menu entra em qual página, com qual paleta e tipografia — incluindo o toggle de tema, o elemento-assinatura de cada página e a escala de cor do mapa. As duas coisas não se substituem.


## Revisão para publicação — 2026-10-10

Foram consultadas as fontes oficiais de [Anime.js](https://animejs.com/documentation/svg), [Motion](https://motion.dev/docs/react-accessibility), [Kokonut UI](https://kokonutui.com/) e [Manus](https://manus.im/). A aplicação aproveita os princípios úteis: desenho da curva SVG uma vez, transições curtas ao abrir resultados de busca e um campo de ação principal evidente. O movimento usa o `motion` já instalado; não foi acrescentado outro motor nem copiado componente pago. A curva e o hero continuam sendo as assinaturas existentes.

A lista de busca em `/discover` e `/compare` entra com opacidade e deslocamento de 4 px por 150 ms. Setas percorrem resultados habilitados, `Enter` escolhe e `Esc` fecha. Enquanto a URL está sendo atualizada, outra escolha fica bloqueada. Resultados da consulta anterior não são mostrados durante o debounce. Consultas canceladas recebem o `AbortSignal` do TanStack Query; toda chamada de leitura tem timeout de 30 s e recomendações no servidor têm 60 s.

A preferência de movimento reduzido também é aplicada ao scroll do mapa e acompanhada ao vivo no hero: a expansão e o espaço extra são removidos. O backdrop usa `next/image`, com prioridade e tamanho declarado, e o hover dos pôsteres move somente quando o visitante permite movimento.

A publicação inclui ícone, imagem de compartilhamento, `robots.txt`, sitemap dos dois idiomas e URLs canônicas que preservam o caminho configurado por `NEXT_PUBLIC_BASE_PATH`.
