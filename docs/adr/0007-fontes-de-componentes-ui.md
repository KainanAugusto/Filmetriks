# ADR 0007 — Fontes de componentes de UI e motor de animação

**Status:** aceito · 2026-08-17

## Contexto

O projeto quer identidade visual premium — o próprio [`00-VISAO.md`](../00-VISAO.md) já rejeita a estética de "dashboard admin genérico". Kainan pediu explicitamente componentes de qualidade de sites como originkit.dev, skiper-ui.com, reactbits.dev e three.js, além de shadcn/ui (obrigatório), com animação coerente com o produto — e nunca CSS solto ou Bootstrap.

Ao mesmo tempo, [`00-VISAO.md`](../00-VISAO.md) trava **custo zero** como restrição dura do projeto inteiro. Essas duas coisas colidem na prática: verificação directa dos quatro sites mostrou que nem tudo neles é gratuito.

O que a verificação encontrou:

| Fonte | Modelo | Verificado em |
|---|---|---|
| **React Bits** | "Free For All" — dezenas de componentes gratuitos, código é seu. Tier "Pro" pago (134 componentes extras, blocks, templates) | reactbits.dev/get-started/introduction |
| **Originkit** | Gratuito, beta, copy-paste | originkit.dev/intro |
| **Skiper UI** | **Misto** — cada componente listado é marcado `Free Component` ou `Premium Component`. Premium custa $129 (lifetime) ou $549 (com Figma) | skiper-ui.com/components, skiper-ui.com/pricing |
| **shadcn/ui** | Sempre gratuito, MIT | ui.shadcn.com |
| **three.js / react-three-fiber** | Sempre gratuito, MIT | npm |

Ou seja: **Skiper UI, especificamente, tem uma armadilha de custo real.** As peças mais chamativas do catálogo (`Interactive3d Hero`, `Vercel Liquid simulation`, `Nike preloader`) estão atrás do paywall. Um agente seguindo só "use Skiper UI" sem checar a tag de cada componente compraria acesso pago sem autorização — violação direta da restrição de custo zero.

Também havia uma decisão de motor de animação em aberto: Framer Motion foi renomeado para **Motion** (pacote npm `motion`, import `motion/react`; `framer-motion` é agora um alias legado). E GSAP, historicamente com plugins pagos (Club GreenSock), **ficou 100% gratuito em abril de 2025** — incluindo ScrollTrigger e SplitText, liberado para uso comercial. Isso muda o cálculo: GSAP deixou de ser "ferramenta com pegadinha de preço" e passou a ser uma opção totalmente segura.

## Decisão

**Componentes, em ordem de preferência:**

1. **shadcn/ui** — obrigatório para todo primitivo de interface (botão, diálogo, tabela, input). Sempre gratuito.
2. **React Bits** (reactbits.dev) — fonte primária para peças visuais/animadas (backgrounds, texto animado, cards, hovers). Usar **apenas o tier gratuito**. Nunca instalar nada do catálogo "Pro".
3. **Originkit** (originkit.dev) — fonte secundária, mesmo critério. É beta: reverificar a licença no momento de copiar cada componente, já que é copy-paste (o código entra no repo; o site poder mudar de política depois não afeta o que já foi copiado).
4. **Skiper UI** (skiper-ui.com) — **somente componentes marcados `Free Component` na listagem do site.** Nunca um marcado `Premium Component`, nunca sem checar a tag primeiro.

**Motor de animação:**

- **`motion`** (import de `motion/react`) para animação orientada a componente: hover, entrada, transição de layout, orquestração de página.
- **GSAP** para animação de texto, scroll-driven e timelines complexas — é do que boa parte dos componentes do React Bits depende (ex.: `SplitText` pede `gsap`).
- Nunca as duas resolvendo o mesmo problema na mesma página.

**Three.js / React Three Fiber:** aprovado tecnicamente (versões vetadas em [`10-FRONTEND-UI.md`](../10-FRONTEND-UI.md)), mas **não instalado agora**. Sem página real ainda para justificar o peso, instalar seria especulativo. Entra quando uma página específica — candidatos naturais: Movie Map (Fase 7), constelação de similares (Fase 3) — precisar dele de fato.

**Regra dura, adicionada ao [`CLAUDE.md`](../../CLAUDE.md):** nenhum componente pago é instalado sem autorização explícita do usuário no chat, mesmo que o site de origem seja um dos aprovados. A tag `Free`/`Premium` do próprio site é a fonte da verdade — checar antes de copiar, não depois.

Detalhamento técnico completo (versões, comandos, estrutura de pastas, proveniência) em [`10-FRONTEND-UI.md`](../10-FRONTEND-UI.md).

## Consequências

**Positivas**
- O produto pode ter identidade visual forte sem violar a restrição de custo zero.
- A tabela de proveniência torna auditável de onde veio cada peça visual — relevante porque três das quatro fontes são sites de terceiros fora do nosso controle de versionamento.
- GSAP virar gratuito remove uma restrição que existiria até 2025 — o projeto se beneficia de um evento externo recente.

**Negativas**
- Skiper UI vira uma fonte "com cuidado": exige checar a tag antes de cada uso, não é copy-paste despreocupado como React Bits.
- Três fontes de componente (mais shadcn) é mais superfície de manutenção do que uma só. Mitigado por serem todas copy-paste — não são dependências de runtime que possam quebrar por atualização externa, exceto pelas libs de animação que elas importam (`motion`, `gsap`), essas sim versionadas no `package.json`.
- Originkit sendo beta é um risco de continuidade do site (não do código já copiado). Aceito — o custo de esperar um "Originkit 1.0" não vale a pena.

## Alternativas descartadas

**Comprar o tier Premium do Skiper UI.** Contraria a restrição de custo zero definida desde [`00-VISAO.md`](../00-VISAO.md). Se o portfólio pedir uma peça específica que só existe lá paga, a decisão de pagar é do usuário, não do agente — nunca automática.

**Ignorar os sites pedidos e usar só shadcn.** Atende "nunca CSS/Bootstrap puro" mas não atende "componentes de qualidade premium" nem "animações bonitas" — shadcn é deliberadamente não-estilizado/não-animado por design.

**Instalar react-three-fiber agora "para não esquecer depois".** As versões já estão documentadas em `10-FRONTEND-UI.md` para quando forem necessárias; instalar sem uma página que as consuma é peso morto no bundle e no `package.json`, contra a diretriz de não construir antes do necessário.
