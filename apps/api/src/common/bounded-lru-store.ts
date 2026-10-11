import { Keyv } from 'keyv';

/**
 * A Map that never holds more than `maxEntries` keys: reading a key marks it
 * recently used, writing past the limit evicts the least recently used.
 *
 * It is the store under the in-memory cache (app.module.ts). The app has no
 * database (docs/adr/0008-somente-api-sem-banco.md) and caches TMDB
 * responses only to stay inside TMDB's rate limit — short TTLs, and a hard
 * ceiling on how much is ever kept, so the cache can't grow into a mirror.
 *
 * Extending Map keeps it a drop-in Keyv store (Keyv wraps whatever store
 * @nestjs/cache-manager is given), and values are kept as-is, unserialized.
 */
export class BoundedLruStore<V = unknown> extends Map<string, V> {
  constructor(private readonly maxEntries: number) {
    super();
  }

  override get(key: string): V | undefined {
    if (!super.has(key)) return undefined;
    const value = super.get(key) as V;
    super.delete(key);
    super.set(key, value);
    return value;
  }

  override set(key: string, value: V): this {
    if (super.has(key)) super.delete(key);
    super.set(key, value);
    while (this.size > this.maxEntries) {
      const oldest = super.keys().next();
      if (oldest.done) break;
      super.delete(oldest.value);
    }
    return this;
  }
}

/**
 * The Keyv instance the cache module is given. Serialization is switched
 * off on purpose: Keyv JSON-encodes by default, which would turn every
 * cached `Date` into a string on a cache hit — values here never leave the
 * process, so they're kept as the objects they are.
 */
export function inMemoryKeyv(maxEntries: number): Keyv {
  return new Keyv({
    store: new BoundedLruStore(maxEntries),
    serialize: undefined,
    deserialize: undefined,
  });
}
