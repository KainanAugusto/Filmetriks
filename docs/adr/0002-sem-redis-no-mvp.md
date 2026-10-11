# ADR 0002 — Sem Redis

**Status:** aceito · 2026-08-17

> **Nota · 2026-10-08:** desde o [ADR 0008](0008-somente-api-sem-banco.md) não há banco nem jobs de sincronização — score e similaridade são calculados por request e cacheados em memória (LRU de 5.000 entradas); o contexto abaixo descreve o modelo anterior. A decisão continua valendo.

## Contexto

A proposta original listava Redis como "opcional" na stack. Vale examinar o que ele resolveria aqui.

Perfil de carga real do projeto:

- **uma** instância da API, auto-hospedada;
- tráfego de portfólio — dezenas de visitas por dia, não milhares por segundo;
- o dado quente (score, percentil, similares) está **precomputado em colunas indexadas**, não calculado por request;
- o dado que se beneficia de cache é passthrough do TMDB e agregação, ambos com TTL generoso (1h a 24h).

Redis entrega três coisas: cache compartilhado entre instâncias, persistência de cache entre restarts, e estruturas de dado especializadas. Nenhuma das três se aplica: há uma instância, restart é raro e o cache reaquece em segundos, e não há uso para sorted set nem pub/sub.

## Decisão

Sem Redis. Cache em três camadas:

1. **`CacheModule` do NestJS**, in-memory, para passthrough e agregações.
2. **`Cache-Control`** nas respostas.
3. **`revalidate`** do Next nas páginas estatificáveis.

Invalidação: os jobs de sync limpam as chaves de agregação ao terminar; o resto expira por TTL.

## Consequências

**Positivas**
- Um serviço a menos no Compose, uma dependência a menos, uma variável de conexão a menos.
- `docker compose up` mais rápido e mais fácil de reproduzir.
- Sem uma classe inteira de bug: conexão caindo, chave órfã, serialização.

**Negativas**
- Cache é perdido no restart da API. Reaquece em segundos, sob carga de portfólio.
- Escalar horizontalmente exigiria cache distribuído. Gatilho registrado no [backlog condicionado](../08-ROADMAP.md#backlog-condicionado): *se* houver mais de uma instância.

## Nota

Numa avaliação de portfólio, um Redis sem função demonstra menos do que a decisão de não usá-lo com o motivo escrito. Stack inflada lê como falta de critério; a ausência justificada lê como julgamento. Este ADR é o artefato — não o Redis.
