/**
 * Single source of API contract. Spec: docs/04-API-CONTRATO.md.
 *
 * The API validates request and response with the same schemas the web app
 * uses to type them — a divergent contract becomes a compile error rather
 * than a production bug. See docs/adr/0005-monorepo-pnpm-workspaces.md.
 */

export * from './schemas/common.js';
export * from './schemas/health.js';
export * from './schemas/movies.js';
export * from './schemas/analytics.js';
export * from './schemas/people.js';
export * from './schemas/recommendations.js';
