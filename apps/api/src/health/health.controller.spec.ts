import { ConfigService } from '@nestjs/config';
import { createCache } from 'cache-manager';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnalyticsService } from '../analytics/analytics.service';
import { GenresService } from '../genres/genres.service';
import { ReferenceService } from '../reference/reference.service';
import { DiscoverCounter } from '../tmdb/discover-counter';
import { TmdbClientService } from '../tmdb/tmdb-client.service';
import { HealthController } from './health.controller';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function services(credentials: Record<string, string> = { TMDB_ACCESS_TOKEN: 'test-token' }) {
  const tmdb = new TmdbClientService(new ConfigService(credentials));
  const counter = new DiscoverCounter(tmdb);
  const reference = new ReferenceService(tmdb, counter);
  const cache = createCache();
  return {
    tmdb,
    reference,
    health: new HealthController(tmdb, reference),
    analytics: new AnalyticsService(tmdb, counter, reference, new GenresService(tmdb, cache), cache),
  };
}

describe('passive health and constrained-host warmup', () => {
  it('serves repeated cold health reads without creating external requests', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { health } = services();

    expect(health.live()).toEqual({ status: 'ok' });
    expect(health.check()).toEqual({ status: 'degraded', tmdb: 'unknown', reference: null });
    health.check();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('distinguishes missing credentials from a dependency not checked yet', () => {
    const { health } = services({});
    expect(health.live()).toEqual({ status: 'ok' });
    expect(health.check().tmdb).toBe('down');
  });

  it('reports successful reads, authentication failure and later recovery passively', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ genres: [] })))
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ genres: [] })));
    vi.stubGlobal('fetch', fetchMock);
    const { tmdb, health } = services();

    await tmdb.getGenres();
    expect(health.check().tmdb).toBe('up');
    await expect(tmdb.getGenres()).rejects.toMatchObject({ status: 401 });
    expect(health.check().tmdb).toBe('down');
    await tmdb.getGenres();
    expect(health.check().tmdb).toBe('up');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('skips scheduled bulk requests when warmup is disabled', async () => {
    vi.stubEnv('TMDB_WARMUP_ENABLED', 'false');
    vi.stubEnv('TMDB_REFERENCE_WARMUP_ENABLED', 'false');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { reference, analytics } = services();

    await reference.refresh();
    await analytics.warmGlobalCounts();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes the reference without warming analytics in reference-only mode', async () => {
    vi.stubEnv('TMDB_WARMUP_ENABLED', 'false');
    vi.stubEnv('TMDB_REFERENCE_WARMUP_ENABLED', 'true');
    const { reference, analytics, tmdb } = services();
    const counts = vi.spyOn(tmdb, 'getMovieCount').mockResolvedValue(10);
    vi.spyOn(tmdb, 'discoverMovies').mockResolvedValue({
      page: 1, total_pages: 1, total_results: 10, results: [],
    });
    const countries = vi.spyOn(tmdb, 'getCountries')
      .mockRejectedValue(new Error('Analytics must remain disabled'));

    await reference.refresh();
    expect(reference.peek()?.movieCount).toBe(10);
    expect(counts).toHaveBeenCalled();
    const referenceCalls = counts.mock.calls.length;

    await analytics.warmGlobalCounts();
    expect(countries).not.toHaveBeenCalled();
    expect(counts).toHaveBeenCalledTimes(referenceCalls);
  });
});
