import { describe, expect, it } from 'vitest';

import { movieSearchQuerySchema } from './movies.js';
import { personSearchQuerySchema } from './people.js';

describe.each([
  ['movie', movieSearchQuerySchema],
  ['person', personSearchQuerySchema],
])('%s search pagination', (_name, schema) => {
  it('defaults to the first page and accepts the last accessible TMDB page', () => {
    expect(schema.parse({ q: 'Matrix' }).page).toBe(1);
    expect(schema.parse({ q: 'Matrix', page: '500' }).page).toBe(500);
  });

  it.each(['0', '501', '1.5', 'invalid'])('rejects invalid page %s before any upstream request', (page) => {
    expect(schema.safeParse({ q: 'Matrix', page }).success).toBe(false);
  });
});
