import { createCache } from 'cache-manager';
import { describe, expect, it } from 'vitest';

import { BoundedLruStore, inMemoryKeyv } from './bounded-lru-store';

describe('BoundedLruStore', () => {
  it('never holds more than its limit, evicting the least recently used', () => {
    const store = new BoundedLruStore<number>(2);
    store.set('a', 1);
    store.set('b', 2);
    store.get('a'); // 'a' is now the most recent
    store.set('c', 3);
    expect([...store.keys()]).toEqual(['a', 'c']);
    expect(store.size).toBe(2);
  });

  it('works as the cache-manager store, with TTL and values kept as-is', async () => {
    const cache = createCache({ stores: [inMemoryKeyv(10)] });
    const date = new Date('2026-10-08T00:00:00Z');
    await cache.set('k', { date }, 1000);
    const hit = await cache.get<{ date: Date }>('k');
    expect(hit?.date).toBeInstanceOf(Date);
    expect(hit?.date.getTime()).toBe(date.getTime());
  });
});
