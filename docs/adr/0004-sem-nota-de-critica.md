# ADR 0004 — Sem nota de crítica; três eixos reais

**Status:** aceito · 2026-08-17

## Contexto

A proposta original previa, na página de filme, três barras:

```
POPULARITY  ███████████████████
CRITICS     ████████████████
AUDIENCE    ██████████████████
```

E listava `critic score` e `audience score` como entradas do score composto.

**O TMDB não fornece nenhum dos dois.** A API expõe:

- `vote_average` — média dos votos de **usuários** do TMDB, 0–10;
- `vote_count` — quantidade de votos;
- `popularity` — número proprietário, não documentado, que muda todo dia.

Não há nota de crítica. Não há nota de audiência separada — `vote_average` **é** a nota de audiência. Rotten Tomatoes e Metacritic não estão na API e não têm API pública gratuita.

Portanto as barras `CRITICS` e `AUDIENCE` só existiriam de três formas: derivando as duas do mesmo `vote_average` com rótulos diferentes; inventando uma transformação e chamando de crítica; ou deixando `CRITICS` vazia.

## Decisão

Três eixos, todos derivados de dado que o TMDB realmente fornece, todos com nome honesto:

| Eixo | Fonte | Rótulo (en-US / pt-BR) |
|---|---|---|
| **Quality** | `vote_average` corrigido por prior bayesiano | *Audience Rating* / *Nota do público* |
| **Engagement** | percentil de `ln(1 + vote_count)` | *Engagement* / *Engajamento* |
| **Momentum** | percentil de `popularity` | *Momentum* / *Momentum* |

Nenhum eixo é rotulado como crítica, em nenhum lugar do produto.

Regra derivada, em [`CLAUDE.md`](../../CLAUDE.md): **nenhum dado exibido pode ser fabricado.** Sem inventar eixo, sem rotular voto de usuário como crítica, sem preencher campo vazio com estimativa.

## Consequências

**Positivas**
- Todo número na tela é rastreável até um campo da API. A página de score aguenta escrutínio.
- Os três eixos passaram a medir dimensões **de fato diferentes** — qualidade corrigida, volume de engajamento e atenção do momento. `CRITICS` e `AUDIENCE` derivados da mesma fonte seriam dois rótulos para o mesmo dado, o que é pior visualização que um eixo só.
- `Engagement` acabou sendo mais informativo que uma nota de crítica falsa: distingue o filme de nicho bem avaliado do clássico consagrado.

**Negativas**
- Não é possível mostrar divergência crítica-público, que é uma comparação genuinamente interessante. Aceito.
- Quem espera Rotten Tomatoes não encontra. Mitigado pela página de score, que explica o que cada eixo é e de onde vem.

## Alternativas descartadas

**Rotular `vote_average` como crítica.** Dado fabricado. Num portfólio, o custo de ser pego é maior que o ganho de uma barra a mais — e um avaliador que conhece o TMDB percebe imediatamente.

**Adicionar OMDb para trazer RT e Metacritic reais.** O free tier é de 1000 requests/dia. Cobriria ~1000 dos 20.000 filmes, ou seja ~5% — criando um campo nulo na esmagadora maioria, mais uma segunda fonte para sincronizar e reconciliar. Registrado no [backlog condicionado](../08-ROADMAP.md#backlog-condicionado) com gatilho: *se* o limite deixar de ser restritivo.

**Deixar `CRITICS` vazia.** Espaço morto anunciando um dado que nunca vem.
