# Documentação — Filmetriks

Toda a documentação é em **PT-BR**. Código, identificadores e rotas em **inglês**.

Se você é um agente trabalhando neste repositório, comece por [`../CLAUDE.md`](../CLAUDE.md) — ele tem as regras duras e diz qual documento ler antes de cada tipo de tarefa.

---

## Ordem de leitura

Para entender o projeto do zero, nesta ordem:

1. [`00-VISAO.md`](00-VISAO.md) — o problema, o posicionamento e o que ficou deliberadamente fora
2. [`01-ARQUITETURA.md`](01-ARQUITETURA.md) — somente API: fluxo de dado, referência diária, cache
3. [`02-REGRAS-DE-NEGOCIO.md`](02-REGRAS-DE-NEGOCIO.md) — **documento normativo**: score, referência estatística, similaridade, recomendação
4. [`03-MODELO-DE-DADOS.md`](03-MODELO-DE-DADOS.md) — não há banco: o que fica em memória, por quanto tempo, e o que não existe
5. [`04-API-CONTRATO.md`](04-API-CONTRATO.md) — endpoints e shapes
6. [`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md) — consumo da API do TMDB: limites, contagens exatas, jobs agendados
7. [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md) — páginas, dados e estados obrigatórios
8. [`07-I18N.md`](07-I18N.md) — dois idiomas, duas camadas
9. [`08-ROADMAP.md`](08-ROADMAP.md) — fases com critério de saída verificável
10. [`09-CONVENCOES.md`](09-CONVENCOES.md) — nomenclatura, testes, commits
11. [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md) — motor de animação, fontes de componente, o que é gratuito e o que não é

[`design.md`](design.md) — direção visual. Os insumos funcionais estão no final de [`06-PAGINAS-E-UX.md`](06-PAGINAS-E-UX.md); o menu técnico de componentes está em [`10-FRONTEND-UI.md`](10-FRONTEND-UI.md).

---

## ADRs

Decisões arquiteturais, **incluindo as rejeitadas com o motivo**. Antes de propor banco de dados, Redis, autenticação, embeddings ou espelhamento do TMDB: essas ideias já foram avaliadas e recusadas aqui.

| | Decisão |
|---|---|
| [0001](adr/0001-postgres-substrato-nao-espelho.md) | Postgres como substrato estatístico, não espelho do TMDB — **superado pelo 0008** |
| [0002](adr/0002-sem-redis-no-mvp.md) | Sem Redis |
| [0003](adr/0003-sem-autenticacao.md) | Sem autenticação |
| [0004](adr/0004-sem-nota-de-critica.md) | Sem nota de crítica; três eixos reais |
| [0005](adr/0005-monorepo-pnpm-workspaces.md) | Monorepo com pnpm workspaces |
| [0006](adr/0006-pagina-unica-para-pessoas.md) | Página única para pessoas |
| [0007](adr/0007-fontes-de-componentes-ui.md) | Fontes de componentes de UI e motor de animação |
| [0008](adr/0008-somente-api-sem-banco.md) | Somente API: sem banco de dados |

Novo ADR quando: adotar ou rejeitar tecnologia · mudar limite de escopo · reverter decisão anterior. Numeração sequencial, nunca reaproveitada. Reverter um ADR é escrever um novo que o supera — não editar o antigo. No antigo muda só a linha de status; uma nota datada no topo é aceitável quando o contexto dele ficou desatualizado mas a decisão continua valendo.

---

## Manutenção

`docs/` é o contrato com quem trabalha no repositório depois. Divergência entre código e documentação é o modo de falha mais caro do projeto: é o que faz o próximo agente construir sobre especificação errada.

Mudança de código que **não** pode ser mergeada sem o doc atualizado no mesmo commit:

| Mudou | Atualize |
|---|---|
| Fórmula, peso ou limiar de score, ou a construção da referência | `02-REGRAS-DE-NEGOCIO.md` |
| Features, pesos ou fontes de candidatos de similaridade | `02-REGRAS-DE-NEGOCIO.md` |
| Estrutura de `MovieRecord` ou `Reference`, ou TTL de cache | `03-MODELO-DE-DADOS.md` |
| Qualquer endpoint | `04-API-CONTRATO.md` |
| Cliente TMDB, job agendado ou contagem do `/discover` | `05-SINCRONIZACAO-TMDB.md` |
| Página ou estado de página | `06-PAGINAS-E-UX.md` |
| Adoção ou rejeição de tecnologia | novo ADR |
