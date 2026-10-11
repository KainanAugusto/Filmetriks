# Design — Programa de festival

> **Status:** aceito · 2026-10-08. Direção escolhida pelo autor do projeto entre três propostas ("Programa de festival", "Laudo de laboratório", "Cinema noturno"); este documento foi redigido pelo agente a partir dessa escolha e é a autoridade sobre paleta, tipografia, movimento e componentes até o autor revisá-lo.

As restrições funcionais que esta direção acomoda continuam no fim de [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md); o menu técnico (o que instalar, de onde copiar, o que é gratuito) continua em [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md).

---

## Tese

O projeto é sobre **cinema medido**. A interface fala dois vocabulários ao mesmo tempo, e nenhum deles é "dashboard de admin":

| Vocabulário | De onde vem | Como aparece |
|---|---|---|
| **Programa de festival** | catálogo de Cannes, Berlinale, Mostra | título como cartela de abertura; ficha técnica em caixa-alta condensada; seções com nome de programação (*Seleção oficial*, *Fora de competição*, *Em cartaz*) |
| **Estatística** | distribuição, percentil, prior | percentil desenhado como **posição numa curva**, não como barra de progresso; a média corrigida desenhada como um puxão em direção à média dos elegíveis (`C`) |

Barra de progresso arredondada não existe neste produto. Um número entre 0 e 1 é sempre mostrado como posição numa distribuição real, ou como número.

---

## Elemento-assinatura: a leitura

**Uma curva de distribuição com um marcador.** É o que o Filmetriks faz — dizer onde um filme está em relação a todos os outros — e por isso é o único elemento que se repete em todas as escalas:

- **Home:** a distribuição de notas (`vote_average`) dos filmes elegíveis ao score, grande, com `C` marcado — o centro para onde o prior puxa cada nota. É a tese da página.
- **Página de score:** uma curva por componente — o histograma de notas com a nota crua, `C` e o `Q` corrigido marcados; a curva acumulada de votos (engajamento, eixo em log) e a de popularidade (momentum) —, cada uma com o marcador do filme no percentil exato.
- **Página de filme:** versões pequenas e estáticas das mesmas curvas no painel de medição, com os mesmos pontos de `/movies/:id/score`.

As curvas vêm prontas da API, a partir da referência estatística do dia: contagens exatas do TMDB nos nós, interpolação documentada entre eles ([`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md#referência-estatística)). O frontend desenha os pontos como chegam. Nada é suavizado a ponto de inventar forma que o dado não tem.

---

## Paleta

Tema escuro é o padrão — a sala de projeção. O claro existe com toggle visível no cabeçalho (o `next-themes` já seguia o sistema; o toggle grava a escolha).

### Superfícies e tinta

| Papel | Escuro | Claro |
|---|---|---|
| Plano da página (cabine) | `#0F0D0B` | `#F5F5F2` |
| Superfície de cartão e gráfico | `#171410` | `#FCFCFA` |
| Preenchimento discreto | `#221E19` | `#ECEBE6` |
| Fio (borda, grade) | `#2C2823` | `#DCDAD3` |
| Tinta principal (branco de tela) | `#ECE6DA` | `#16130F` |
| Tinta secundária | `#A69D90` | `#5C574F` |
| **Tungstênio** (acento, foco, links) | `#E8A33D` | `#8F5800` |

Um único acento. Tungstênio é a cor da lâmpada de projetor a 3200 K — vem do assunto, não de uma paleta pronta. No claro ele escurece para manter contraste AA como texto.

### Gráficos — validada, não escolhida no olho

Os três componentes do score têm cor própria, e as cores vêm do mesmo lugar: as fontes de luz da cinematografia. Temperatura de cor é o eixo âmbar ↔ azul (tungstênio ↔ luz do dia); o eixo complementar da correção de cor é verde ↔ magenta.

| Slot | Papel | Escuro | Claro |
|---|---|---|---|
| 1 | Nota do público (tungstênio) | `#C4851F` | `#A86A00` |
| 2 | Engajamento (luz do dia) | `#4F8FE0` | `#2A6FCB` |
| 3 | Momentum (magenta) | `#D55181` | `#C2417E` |
| 4 | quarta série (`/compare`) | `#9085E9` | `#6A5BD0` |

Validada com o validador da skill de dataviz (`validate_palette.js`), simulação Machado–Oliveira–Fernandes 2009:

- slots 1–3 com **todos os pares** em jogo (dispersão, sobreposição): pior ΔE sob daltonismo **12,1** escuro / **12,2** claro (alvo ≥ 8), pior ΔE em visão normal 18,7 / 18,6 (piso ≥ 15);
- slots 1–4 em pares adjacentes (barras, linhas): pior ΔE 15,9 escuro / 12,5 claro;
- todos ≥ 3:1 contra a superfície de gráfico.

Vermelho de luz de segurança foi a primeira escolha para momentum e **reprovou**: colapsa com o âmbar sob deuteranopia (ΔE 3–5). Verde-água no quarto slot também reprovou ao lado do magenta (ΔE 1,6). Ficou registrado porque é exatamente o tipo de escolha "bonita no olho" que este processo existe para pegar.

Gráfico de série única usa o slot 1. Texto nunca usa a cor da série — valor e rótulo ficam na tinta; a identidade vem da marca colorida ao lado.

### Sequencial (mapa)

Uma rampa de tungstênio, de perto da superfície até o acento — escuro `#3C2A13 → #FFB245`, claro `#FAE4CC → #7B3300`, 7 passos em OKLCH com L monotônico. Escala logarítmica, porque contagem por país é cauda longa (EUA na casa das centenas de milhar, dezenas de países abaixo de cem). A escala é fixa em potências de dez e vem pronta da API: `scale.thresholds` = 10, 100, 1 mil, 10 mil, 100 mil, e cada país chega com o seu `bucket` (0 a 5). Os 7 passos são os tokens `--seq-0` … `--seq-6` de `globals.css`; o mapa usa os seis de cima — `bucket` 0 → `--seq-1` … `bucket` 5 → `--seq-6` —, porque `--seq-0` fica perto demais da superfície para ler como dado. País sem dado: o preenchimento discreto (`--muted`, `#221E19` / `#ECEBE6`), **nunca** um passo da rampa — sem dado não é zero.

---

## Tipografia

Três papéis, três famílias, nenhuma delas a escolha que se faria para qualquer projeto:

| Papel | Família | Uso |
|---|---|---|
| **Cartela** | Bodoni Moda (variável, `opsz` 6–96, itálico) | títulos de página, título do filme, a tese da home. Didone de alto contraste — a letra dos títulos de abertura e da identidade de festival. Só acima de ~28px |
| **Texto** | Archivo (variável, `wdth` 62–125) | corpo em largura normal; **ficha técnica** em caixa-alta, largura 75%, espaçamento 0.08em — a linha "EUA · 2014 · 2H49 · INGLÊS" de um catálogo de festival |
| **Número** | IBM Plex Mono | todo número: score, percentil, votos, contagem, data em tabela. Tabular onde alinha em coluna |

Escala (rem): cartela 8,5 / 5 / 2,75 / 1,75 (com `clamp` para 375px) · texto 1 / 0,875 · rótulo 0,6875–0,75 em caixa-alta condensada.

O número grande do score usa o mono, não a serifa: número é sempre mono neste produto, e um hero numérico em serifa leria como decoração.

---

## Movimento

No máximo um elemento fortemente animado por página ([`10-FRONTEND-UI.md`](10-FRONTEND-UI.md)):

| Página | Assinatura animada | O resto |
|---|---|---|
| `/` | a curva da home se desenha uma vez ao carregar | estático |
| `/movies/[id]` | hero de backdrop que se expande com o scroll (`ScrollExpand`, React Bits), curto | hover discreto |
| `/movies/[id]/score` | barra de progresso de leitura + capítulos entrando ao rolar | estático |
| demais | nenhuma | hover discreto |

`prefers-reduced-motion` desliga tudo isso no CSS e no JS (`useReducedMotion` do `motion`).

---

## Linguagem de programação (de festival)

| Estado do produto | Nome na interface | Por quê |
|---|---|---|
| Top 10 por Filmetriks Score num pool de candidatos (top rated do TMDB + elegíveis mais votados) | **Seleção oficial** | a lista que "venceu" a medição. O tamanho do pool aparece na tela: não é o ranking de todos os filmes |
| Lista de tendência do dia do TMDB, na ordem do TMDB | **Em alta hoje** | atenção agora — rotulada como tal, para não parecer qualidade |
| Filme não elegível (Regra 4: menos de 100 votos ou sem data) | **Fora de competição** | no festival, o filme é exibido sem concorrer. É exatamente o estado: página completa, sem Filmetriks Score. Decisão de design, não erro ([Regra 4](02-REGRAS-DE-NEGOCIO.md#regra-4--elegibilidade), [ADR 0008](adr/0008-somente-api-sem-banco.md)) |
| Score provisório | **Estreia recente** + a frase "o score ainda vai se mover" | o texto está no próprio selo, legível sem tooltip (toque não tem hover) |
| Filmes em cartaz | **Em cartaz** | programação real dos cinemas, BR ou EUA conforme o idioma |

Numeração de capítulo (01, 02, 03…) aparece só onde a ordem é informação: os componentes do score são as parcelas de uma soma, na ordem da fórmula. Em outras páginas, seções não são numeradas.

---

## Restrições funcionais

Continuam valendo, sem exceção — ver [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md):

- O breakdown do score é a peça central do produto.
- *Seleção oficial* e *Em alta hoje* visualmente distinguíveis.
- Todo gráfico carrega rótulo de origem: `tmdb-global` ("Todo o TMDB") ou `tmdb-eligible` ("Filmes com 100+ votos no TMDB").
- Não há histórico nem ranking geral ([ADR 0008](adr/0008-somente-api-sem-banco.md)): nenhum slot para eles.
- Três eixos, nunca rotulados como crítica.
- Texto cresce ~20% em pt-BR; nada quebra.
- Piso: responsivo até 375px · foco de teclado visível · `prefers-reduced-motion` · contraste AA · todo gráfico com tabela equivalente.
