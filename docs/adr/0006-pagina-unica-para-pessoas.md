# ADR 0006 — Página única para pessoas

**Status:** aceito · 2026-08-17

## Contexto

A proposta original previa duas features separadas — *Actor Intelligence* e *Director Intelligence* — com layouts e métricas distintos.

Examinando a fonte de dado, as duas são a mesma coisa:

```
GET /person/{id}/movie_credits
→ { cast: [...], crew: [...] }
```

Uma única call devolve a filmografia inteira. A diferença entre "página de ator" e "página de diretor" é **qual array é agregado**: `cast`, ou `crew` filtrado a `job === "Director"`. Tudo o mais é idêntico — identidade, média de nota, melhores gêneros, timeline, anos ativos.

Duas rotas significariam dois controllers, dois services, dois componentes de página e dois conjuntos de teste, para uma diferença de um filtro.

Há também um problema que duas rotas não resolvem bem: **a divisão não existe na realidade.** Clint Eastwood, Greta Gerwig, Ben Affleck e Takeshi Kitano atuam e dirigem. Com rotas separadas, cada um teria duas páginas, e nenhuma das duas contaria a carreira inteira. Pior: qual rota o link de um card de filme usaria? Precisaria decidir por pessoa, com dado que só existe depois de buscar.

## Decisão

Rota única: **`/people/[id]`**. A página se adapta ao que a pessoa tem de crédito.

```ts
stats: {
  asCast:     { movieCount, averageRating, bestMovie } | null,
  asDirector: { movieCount, averageRating, bestMovie } | null,
  topGenres:  [...],
  activeYears: { from, to } | null
}
```

`asCast` e `asDirector` são **independentemente nullable**:

| Perfil | Comportamento |
|---|---|
| Só atuou | `asDirector: null` → seção de direção omitida |
| Só dirigiu | `asCast: null` → seção de elenco omitida |
| Ambos | Duas seções, **números separados** |

Números separados importa: a média de Eastwood como diretor e como ator são fatos diferentes sobre a mesma pessoa. Fundir as duas produziria um número que não descreve nem uma coisa nem outra.

## Consequências

**Positivas**
- Um controller, um service, um componente, um conjunto de teste.
- Carreiras duplas ganharam representação **melhor** que na proposta original: uma página, duas leituras.
- Todo link para pessoa é `/people/{id}`, sem decisão prévia sobre o papel.

**Negativas**
- A página tem mais estados a cobrir. Enumerados em [`06-PAGINAS-E-UX.md`](../06-PAGINAS-E-UX.md).
- O layout precisa funcionar com uma ou duas seções de stats sem parecer incompleto — restrição para o [`design.md`](../design.md).

## Nota sobre amostra

`averageRating` é média simples de `vote_average` dos filmes com `vote_count >= 50`. Com menos de 3 filmes elegíveis, vem `null` e a UI mostra *"amostra insuficiente"*.

É o mesmo princípio da Regra 1: média sobre amostra pequena não é informação. Exibir *"nota média 9,2"* baseada em um filme seria incoerente com um produto cujo diferencial é justamente corrigir esse erro estatístico.
