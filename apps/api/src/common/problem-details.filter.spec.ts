import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MoviesController } from '../movies/movies.controller';
import { MoviesService } from '../movies/movies.service';
import { problems } from './problem-details';
import { ProblemDetailsFilter } from './problem-details.filter';

describe('HTTP problem responses on cacheable routes', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MoviesController],
      providers: [{
        provide: MoviesService,
        useValue: {
          getById: async () => { throw problems.tmdbUnavailable('Upstream offline.'); },
        },
      }],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  afterAll(async () => { await app.close(); });

  it('overrides success cache headers when TMDB is unavailable', async () => {
    const response = await fetch(`${url}/movies/157336`);

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ status: 503, title: 'TMDB unavailable' });
  });

  it('also prevents caching query validation failures', async () => {
    const response = await fetch(`${url}/movies/search?q=Matrix&page=501`);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
