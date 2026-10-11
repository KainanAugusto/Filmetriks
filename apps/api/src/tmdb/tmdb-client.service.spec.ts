import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TmdbClientService, TmdbHttpError } from './tmdb-client.service';

function client(): TmdbClientService {
  return new TmdbClientService(new ConfigService({ TMDB_ACCESS_TOKEN: 'test-token' }));
}

describe('TmdbClientService requests', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('times out a stalled response body and eventually releases the request', async () => {
    const fetchMock = vi.fn((_url: URL, init: RequestInit) => {
      const signal = init.signal!;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const request = client().getGenres().catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(65_000);

    expect(await request).toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('retries temporary failures and cancels discarded response bodies', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, body: { cancel } })
      .mockResolvedValueOnce(new Response(JSON.stringify({ genres: [] })));
    vi.stubGlobal('fetch', fetchMock);
    const request = client().getGenres();

    await vi.advanceTimersByTimeAsync(1_000);

    await expect(request).resolves.toEqual({ genres: [] });
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a genuine TMDB 404', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('not found', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const tmdb = client();
    const error = await tmdb.getMovieDetails(999).catch((value: unknown) => value);

    expect(error).toBeInstanceOf(TmdbHttpError);
    expect(error).toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(tmdb.peekStatus()).toBe('up');
  });
});
