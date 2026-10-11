import type { Locale, Review, Trailer, WatchProvider, WatchProviders } from 'shared';

import type {
  TmdbReview,
  TmdbVideo,
  TmdbWatchProvider,
  TmdbWatchProviderRegion,
} from '../tmdb/tmdb.types';

/**
 * Pure mappers from TMDB's display-only blocks (videos, watch/providers,
 * reviews) to the `/movies/:id/extras` contract. No I/O, so the choices they
 * encode — which trailer, which region — are tested without the network.
 */

/** The region a locale implies when the request doesn't name one. */
export function defaultRegionFor(locale: Locale): string {
  return locale === 'pt-BR' ? 'BR' : 'US';
}

/** ISO 639-1 part of a locale tag: `pt-BR` → `pt`. */
export function languageOf(locale: Locale): string {
  return locale.slice(0, 2);
}

const TRAILER_TYPES = ['Trailer', 'Teaser'] as const;

/**
 * The one video worth embedding: YouTube only (the only player the page
 * embeds), a Trailer over a Teaser, official over fan-made, the viewer's
 * language over English over anything else, then the most recent. Clips,
 * featurettes and behind-the-scenes never qualify — TMDB lists those first
 * for many films, so "the first video" is usually not a trailer at all.
 */
export function pickTrailer(
  videos: readonly TmdbVideo[],
  locale: Locale,
): Trailer | null {
  const preferred = languageOf(locale);

  const rank = (v: TmdbVideo): number[] => [
    TRAILER_TYPES.indexOf(v.type as (typeof TRAILER_TYPES)[number]),
    v.official ? 0 : 1,
    v.iso_639_1 === preferred ? 0 : v.iso_639_1 === 'en' ? 1 : 2,
    -(v.published_at ? Date.parse(v.published_at) || 0 : 0),
  ];

  const candidates = videos
    .filter(
      (v) =>
        v.site === 'YouTube' &&
        (TRAILER_TYPES as readonly string[]).includes(v.type) &&
        v.key.length > 0,
    )
    .map((v) => ({ v, r: rank(v) }))
    .sort((a, b) => {
      for (let i = 0; i < a.r.length; i++) {
        const diff = a.r[i]! - b.r[i]!;
        if (diff !== 0) return diff;
      }
      return 0;
    });

  const best = candidates[0]?.v;
  if (!best) return null;
  return {
    key: best.key,
    name: best.name,
    language: best.iso_639_1,
    official: best.official,
    publishedAt: best.published_at ? new Date(best.published_at) : null,
  };
}

function toProviders(list: readonly TmdbWatchProvider[] | undefined): WatchProvider[] {
  return [...(list ?? [])]
    .sort((a, b) => a.display_priority - b.display_priority)
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path }));
}

/** One region's offer, or null when no provider lists the movie there. */
export function selectWatchProviders(
  byRegion: Readonly<Record<string, TmdbWatchProviderRegion>>,
  region: string,
): WatchProviders | null {
  const entry = byRegion[region];
  if (!entry) return null;
  const mapped: WatchProviders = {
    region,
    link: entry.link,
    flatrate: toProviders(entry.flatrate),
    free: toProviders(entry.free),
    ads: toProviders(entry.ads),
    rent: toProviders(entry.rent),
    buy: toProviders(entry.buy),
  };
  const total =
    mapped.flatrate.length +
    mapped.free.length +
    mapped.ads.length +
    mapped.rent.length +
    mapped.buy.length;
  return total > 0 ? mapped : null;
}

/** Sorted ISO codes of every region with at least one provider. */
export function regionsWithProviders(
  byRegion: Readonly<Record<string, TmdbWatchProviderRegion>>,
): string[] {
  return Object.keys(byRegion)
    .filter((region) => selectWatchProviders(byRegion, region) !== null)
    .sort();
}

/** The region switch's options: every region with providers plus the one shown, named and sorted for `locale`. */
export function regionOptions(
  byRegion: Readonly<Record<string, TmdbWatchProviderRegion>>,
  current: string,
  locale: Locale,
): Array<{ code: string; name: string }> {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  const collator = new Intl.Collator(locale);
  return [...new Set([current, ...regionsWithProviders(byRegion)])]
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

export const REVIEW_EXCERPT_CHARS = 1200;
export const MAX_REVIEWS = 6;

/**
 * Reviews are user-written markdown-ish text. Rendered as plain text, so
 * markup is stripped rather than interpreted; long reviews are cut at a word
 * boundary and flagged, with the full text one link away on TMDB.
 */
export function toReviewExcerpt(content: string): { excerpt: string; isTruncated: boolean } {
  const plain = content
    .replace(/\r\n?/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_~`#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (plain.length <= REVIEW_EXCERPT_CHARS) return { excerpt: plain, isTruncated: false };

  const cut = plain.slice(0, REVIEW_EXCERPT_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return {
    excerpt: `${(lastSpace > REVIEW_EXCERPT_CHARS * 0.8 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`,
    isTruncated: true,
  };
}

/** Newest first — the review list reads as "what people are saying", not "what they said in 2014". */
export function toReviews(reviews: readonly TmdbReview[]): Review[] {
  return [...reviews]
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
    .slice(0, MAX_REVIEWS)
    .map((r) => ({
      id: r.id,
      author: r.author_details.name || r.author || r.author_details.username || '—',
      rating: r.author_details.rating,
      ...toReviewExcerpt(r.content),
      createdAt: r.created_at,
      url: r.url ?? null,
    }));
}
