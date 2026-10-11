# ADR 0008 — Somente API: sem banco de dados

**Status:** aceito · 2026-10-08 · supera o [ADR 0001](0001-postgres-substrato-nao-espelho.md)

> **Nota · 2026-10-11:** a decisão permanece sem banco. Para a EC2 compartilhada, o cache passou a 500 entradas (padrão geral 1.000, teto configurável 5.000) e o aquecimento completo ficou opt-in (`TMDB_WARMUP_ENABLED=true`). A EC2 usa somente `TMDB_REFERENCE_WARMUP_ENABLED=true` para preparar a referência após abrir HTTP e às 08:30 UTC; séries seguem sob demanda. O restante deste ADR registra a decisão original.

## Contexto

O [ADR 0001](0001-postgres-substrato-nao-espelho.md) pôs um Postgres no centro do projeto como substrato estatístico: um corpus de filmes com `vote_count >= 100`, mantido por jobs de sincronização, porque cinco coisas "só existem com banco" — percentil, prior bayesiano, similaridade própria, histórico e agregação cruzada.

Esse desenho funcionou. Em 2026-10-08 o pipeline rodou pela primeira vez contra o TMDB real: 23.468 filmes carregados, score do corpus inteiro em ~1 s, 469.085 pares de similaridade em ~2 min, critério de saída da Fase 1 aprovado ([`08-ROADMAP.md`](../08-ROADMAP.md)). Este ADR não reverte uma falha.

No mesmo dia, o autor do projeto decidiu explicitamente: **sem banco de dados.** O app consome só a API do TMDB, sempre através da API própria — a chave do TMDB continua sem chegar ao navegador.

O que tornou a decisão viável sem perder o produto foi rever a premissa do ADR 0001 sobre os dois primeiros itens. Percentil e prior não precisam das linhas do corpus; precisam da **distribuição**. E o `/discover/movie` do TMDB devolve contagens exatas em `total_results`, uma request por número:

- `count(vote_count >= t)` em 31 limiares → a curva de engajamento;
- `count(vote_average >= x)` em 33 bordas → o histograma de notas, e dele `C`;
- páginas ordenadas por `popularity` → a popularidade em posições conhecidas → a curva de momentum.

São ~110 requests por dia. Validado contra o banco antes de apagá-lo: `C` reconstruído = 6,474 contra 6,4769 exatos dos 23.468 filmes (erro de 0,003); o Filmetriks Score de *Interstellar* deu 91,64 nas duas formas.

A similaridade também deixou de precisar do banco. Os candidatos que a query SQL gerava passam a vir de duas listas do próprio TMDB — as recomendações do filme e os filmes com as mesmas keywords —, pontuados pela mesma função pura. *The Martian* continua a 0,441 de *Interstellar*, o mesmo valor da era com banco.

Os três itens restantes — histórico, ranking global e agregação arbitrária — não têm substituto. Ficam como perda aceita, abaixo.

## Decisão

1. **Não existe banco de dados.** Sem Postgres, ORM, migration, job de sincronização, snapshot, `CorpusStats`, leitor do arquivo de export, geração de candidatos por SQL ou tabela de similaridade. Tudo isso foi apagado.
2. **Toda leitura é uma chamada ao TMDB feita pela API própria** (`apps/api`), pelo único cliente que fala com `api.themoviedb.org`.
3. **Em memória ficam só duas coisas:** a referência estatística do dia (um objeto, renovado diariamente) e um cache LRU limitado a 5.000 entradas, com registros compactos e respostas do TMDB. O cache existe para respeitar o rate limit do TMDB — não para acumular catálogo.
4. **O frontend só consome a API própria.** Não agrega, não calcula, não ordena dado: a API entrega pronto para renderizar — curvas, décadas, faixas do mapa, nomes localizados e ordenados, comparação alinhada. Sem banco, a API é o único lugar onde o dado ganha forma; um número calculado em dois lugares acaba com dois valores.

Detalhes: referência e regras em [`02-REGRAS-DE-NEGOCIO.md`](../02-REGRAS-DE-NEGOCIO.md), o que fica em memória em [`03-MODELO-DE-DADOS.md`](../03-MODELO-DE-DADOS.md), consumo do TMDB em [`05-SINCRONIZACAO-TMDB.md`](../05-SINCRONIZACAO-TMDB.md).

## Consequências

**Positivas**
- Nada para operar: sem carga inicial, sem job incremental, sem migration, sem backup. `docker compose up` sobe dois serviços, `api` e `web`.
- O dado é tão fresco quanto o TMDB, dentro do TTL do cache. Antes, voto e popularidade só mudavam quando um job os atualizava.
- Qualquer filme de qualquer lista do TMDB tem score sem request extra: todo item de lista já traz `vote_average`, `vote_count`, `popularity`, `release_date`, `adult` e `video`.
- A similaridade continua explicável, com os mesmos pesos e a mesma função pura.
- As análises viraram contagem exata. Reconstruir as séries revelou o teto de 20.001 do `/discover`, que deixava as contagens globais erradas sem aviso desde 2012 — hoje contornado ([`05-SINCRONIZACAO-TMDB.md`](../05-SINCRONIZACAO-TMDB.md)).

**Negativas**
- **Histórico é impossível.** O TMDB não guarda série temporal e não há onde guardar. Sem gráfico de momentum no tempo, sem "subindo esta semana". O gráfico de histórico da Fase 7 saiu do escopo.
- **Ranking global acabou.** "#7 de 23.468" exige o score de todos os elegíveis. A *Seleção oficial* da home é o top 10 por score num pool de candidatos (145 em 2026-10-08), não no conjunto inteiro.
- **E e M são interpolados entre nós**, não percentis exatos sobre linhas. O erro medido está acima; o método, em [`02-REGRAS-DE-NEGOCIO.md`](../02-REGRAS-DE-NEGOCIO.md#referência-estatística).
- **Os candidatos de similaridade dependem das listas do TMDB.** Nossa fórmula decide a ordem; o TMDB decide quem é medido. Um par que nenhuma das duas listas propõe nunca é comparado.
- **Latência a frio:** ~1,7 s para os similares de *Interstellar*; ~3,5 s para recomendações a partir de 4 escolhas. Com cache, a resposta sai da memória.
- **Orçamento de requests:** ~110 por dia para a referência e ~1.000 para as séries globais aquecidas, além do que cada visita pede dentro do TTL.
- **A disponibilidade passa a ser a do TMDB.** Antes, score e similares saíam do banco com o TMDB fora. Agora, com o TMDB fora, a última referência calculada continua servindo e toda leitura de dado responde `503 tmdb-unavailable`.
- **Restart perde a memória.** A referência é recalculada no boot (6,5 s medidos) e as séries globais são aquecidas logo depois.
- **Agregação arbitrária acabou.** "Nota média por gênero" virou "fatia com nota ≥ 7 por gênero": uma contagem exata do TMDB no lugar de uma média que precisaria das linhas.

**Limpeza manual**
- O volume Docker `filmetriks_postgres-data` da era com banco ainda existe na máquina. Apagar dado é decisão do usuário: `docker volume rm filmetriks_postgres-data`.
- O projeto como era antes da virada está em `.archive/pre-api-only-2026-10-08.tar.gz`, ignorado pelo `.gitignore` (o projeto ainda não está em git).

## Alternativas descartadas

**Manter o Postgres (ADR 0001).** Funcionava, com números reais. Descartado pela decisão explícita do autor, e porque o argumento técnico que o sustentava — percentil e prior exigem o corpus — deixou de valer com a referência por contagens. O que o banco ainda comprava, histórico e ranking global, não pagava ETL, migrations, backup e a atualização diária de votos.

**Banco congelado: carregado uma vez, sem jobs.** Voto e popularidade mudam todo dia. Momentum calculado sobre um retrato antigo mede o passado com cara de presente, e a página de score mostraria constantes envelhecendo. Ficaria toda a infraestrutura do banco para servir dado sabidamente velho.

**Rankings do TMDB, sem score próprio.** Exibir `vote_average`, `popularity` e o `/movie/{id}/similar` do TMDB tira do produto a razão de existir — o valor está na regra de negócio própria ([`00-VISAO.md`](../00-VISAO.md)). E o `/similar` foi avaliado: para *Interstellar* devolveu *Frankenstein Unbound*, *Lady Frankenstein* e *Barry Lyndon*.

## Relação com o ADR 0001

Este ADR supera o 0001. Continuam valendo dele: não espelhar o catálogo do TMDB, e contagens globais lidas de `total_results` em vez de linhas guardadas. Deixa de valer: o Postgres e tudo que vivia nele.
