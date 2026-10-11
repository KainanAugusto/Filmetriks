# Build context is the repo root — the api build needs packages/shared.
# See docs/adr/0005-monorepo-pnpm-workspaces.md.

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /repo

# ── deps ────────────────────────────────────────────────────
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile

# ── build ───────────────────────────────────────────────────
FROM base AS build
COPY --from=deps /repo/node_modules node_modules
COPY --from=deps /repo/packages/shared/node_modules packages/shared/node_modules
COPY --from=deps /repo/apps/api/node_modules apps/api/node_modules
COPY . .
RUN pnpm --filter shared build && pnpm --filter api build && pnpm --filter api deploy --prod /out/api

# ── runtime ─────────────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production

COPY --from=build --chown=node:node /out/api ./
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
