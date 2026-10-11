# 00 — Visão

## O problema

Existem milhares de catálogos de filmes. Todos respondem à mesma pergunta: *"quais são os dados deste filme?"* Nenhum responde bem às perguntas seguintes:

- Este filme é bom, ou só é *popular agora*?
- Por que este filme está sendo recomendado para mim?
- Como o cinema mudou por gênero, década e país?
- Como foi a carreira deste diretor, filme a filme?

Nota média sozinha não responde nenhuma delas. Um filme com 3 votos e média 10.0 aparece acima de *O Poderoso Chefão* em qualquer ranking ingênuo. Popularidade mede atenção do momento, não qualidade. E "filmes similares" sem explicação é uma caixa-preta que o usuário não tem motivo para confiar.

## O produto

**Filmetriks** transforma metadado de filme em métrica, ranking e recomendação — com o cálculo aberto na tela.

Três capacidades, nesta ordem de importância:

1. **Filmetriks Score.** Índice composto próprio, 0–100, que combina qualidade estatisticamente corrigida, engajamento e momentum. Cada filme tem uma página que mostra a conta inteira: os valores crus, os normalizados, os pesos, as curvas contra as quais foi medido e as constantes da referência do dia que gerou aquele número.
2. **Similaridade explicável.** "94% de match" acompanhado de *por quê* — as keywords, gêneros e pessoas em comum que produziram aquele número.
3. **Analytics de cinema.** Agregações que nenhuma API entrega prontas: a fatia de filmes bem avaliados por gênero, a contagem exata de filmes por ano, década e país, a carreira de uma pessoa filme a filme.

Tudo isso sem banco de dados: o dado vem da API do TMDB, ao vivo, e o que é próprio do Filmetriks — score, similaridade, agregação — é calculado pela API do projeto a cada leitura ([ADR 0008](adr/0008-somente-api-sem-banco.md)).

## Posicionamento

> Filmetriks — *data-driven movie discovery and analytics.*
> Uma plataforma que transforma metadado de filme em insight, ranking e recomendação explicável.

O que este projeto demonstra, na ordem em que um avaliador técnico percebe:

| Camada | Sinal |
|---|---|
| Dados | Distribuição estatística reconstruída de contagens agregadas do TMDB (~110 requests/dia), validada contra a medição exata; contagem exata além do teto de 20.001 do `/discover` |
| Backend | Regra de negócio pura e testada, um único cliente com rate limit, cache limitado, orçamento de requests explícito — e nenhum dado armazenado |
| Produto | Decisão de escopo justificada, rejeição documentada, transparência de cálculo |
| Frontend | Interface bilíngue, responsiva, com todos os estados de dado cobertos; só renderiza o que a API entrega |

## Não-objetivos

Cada item aqui foi considerado e recusado. O motivo importa tanto quanto a decisão — a lista do que ficou de fora é parte do valor do projeto.

| Não vamos fazer | Por quê |
|---|---|
| Streaming, player, watchlist social | Não é um produto de consumo de vídeo. Não adiciona sinal técnico. |
| Banco de dados ou cópia do catálogo do TMDB | A distribuição que o score precisa sai de contagens do próprio TMDB; o resto é lido ao vivo. Banco seria ETL, migration e backup para guardar o que o TMDB já serve. [ADR 0008](adr/0008-somente-api-sem-banco.md), que supera o [ADR 0001](adr/0001-postgres-substrato-nao-espelho.md) |
| Histórico de momentum, "subindo esta semana" | O TMDB não guarda série temporal e, sem banco, não há onde guardar. Perda aceita no [ADR 0008](adr/0008-somente-api-sem-banco.md) |
| Ranking global ("#7 de 23.468") | Exige o score de todos os filmes elegíveis ao mesmo tempo. Mesma perda aceita |
| Autenticação e contas de usuário | A recomendação funciona stateless. Auth adiciona superfície de segurança e telas sem adicionar sinal. [ADR 0003](adr/0003-sem-autenticacao.md) |
| Nota de crítica / Rotten Tomatoes / Metacritic | O TMDB não fornece. Fabricar é pior que não ter. [ADR 0004](adr/0004-sem-nota-de-critica.md) |
| Séries de TV | Dobra contrato, regras e páginas sem dobrar o que o projeto demonstra. |
| Machine learning, embeddings, busca semântica | Similaridade content-based resolve o caso e é explicável. ML aqui seria complexidade sem ganho perceptível. |
| Redis | Cache in-memory cobre a carga real. [ADR 0002](adr/0002-sem-redis-no-mvp.md) |
| Avaliações e listas do próprio usuário | Depende de auth, que está fora. |

## Restrições

- **Custo zero.** TMDB é gratuito para uso não-comercial. Nada no projeto pode depender de serviço pago.
- **Auto-hospedado.** Roda inteiro via Docker Compose em um servidor próprio: dois serviços, `api` e `web`, sem banco.
- **Uso não-comercial.** A atribuição do TMDB é obrigatória e permanente — ver [`05-SINCRONIZACAO-TMDB.md`](05-SINCRONIZACAO-TMDB.md).
- **Bom vizinho do TMDB.** Teto próprio de 20 req/s, metade do limite documentado; cache em memória para não repetir pergunta.
- **Sem over-engineering.** Toda dependência nova precisa de justificativa registrada em ADR.

## Como saber se deu certo

O projeto atingiu o objetivo quando:

- A *Seleção oficial* — o top 10 por Filmetriks Score num pool de candidatos — contém filmes reconhecivelmente bons, e nenhum filme com poucos votos e média inflada.
- Um visitante consegue ler a página de score e refazer a conta no papel.
- As recomendações a partir de 4 filmes de ficção científica retornam ficção científica, não os filmes mais votados do TMDB.
- Um avaliador técnico consegue entender arquitetura e regra de negócio lendo apenas `docs/`.
