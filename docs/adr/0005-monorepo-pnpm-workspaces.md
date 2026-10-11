# ADR 0005 — Monorepo com pnpm workspaces

**Status:** aceito · 2026-08-17

## Contexto

O projeto tem dois deployables — API NestJS e web Next.js — que compartilham o formato de toda resposta da API. Duas opções: repositórios separados, ou monorepo.

Com repos separados, o contrato entre backend e frontend não tem dono. Ou se duplica a definição de tipo nos dois lados (e ela diverge silenciosamente), ou se publica um pacote em registry (cerimônia de versionamento e release para um consumidor único), ou se gera cliente a partir de OpenAPI (mais um passo de build e mais uma fonte de verdade).

Todas as três resolvem por processo um problema que o compilador pode resolver.

## Decisão

Monorepo com **pnpm workspaces**.

```
apps/api/          NestJS
apps/web/          Next.js
packages/shared/   schemas Zod + tipos derivados
```

`packages/shared` é a **fonte única de contrato**. O backend valida entrada e saída com os mesmos schemas que o frontend usa para tipar as respostas. Contrato divergente vira **erro de compilação**, não bug em produção.

pnpm em vez de npm ou yarn: workspaces nativos, store com link, e resolução estrita que impede um app de importar dependência transitiva do outro sem declarar.

Sem Turborepo ou Nx. Dois apps e um pacote não justificam cache de build distribuído — os scripts do `package.json` raiz bastam. Entra se e quando o build ficar lento.

## Consequências

**Positivas**
- Mudança de contrato quebra o build no mesmo commit, não em produção uma semana depois.
- Um `pnpm install`, um `pnpm dev`, um lockfile.
- Mudança que atravessa backend e frontend cabe num commit atômico e revisável.
- `docs/` fica na raiz, cobrindo os dois apps — importante porque a documentação é o contrato com os próximos agentes.

**Negativas**
- Deploy precisa saber construir um app específico do monorepo. Resolvido no `docker-compose.yml` com contexto de build por app.
- Tooling na raiz precisa considerar os dois workspaces (ESLint, TS paths). Configurado uma vez.

## Alternativa descartada

**Repos separados com pacote npm compartilhado.** Publicar versão a cada mudança de contrato, para um único consumidor, é overhead sem retorno. E a versão do pacote no frontend inevitavelmente fica atrás da do backend — que é exatamente o problema que o compartilhamento deveria eliminar.
