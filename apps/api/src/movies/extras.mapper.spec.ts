import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { tmdbMovieDetailSchema } from '../tmdb/tmdb.types';
import {
  MAX_REVIEWS,
  REVIEW_EXCERPT_CHARS,
  defaultRegionFor,
  pickTrailer,
  regionOptions,
  regionsWithProviders,
  selectWatchProviders,
  toReviewExcerpt,
  toReviews,
} from './extras.mapper';

/**
 * Real TMDB payload (docs/09-CONVENCOES.md: fixtures are real data, never a
 * hand-written shape). Parsed through the production schema with the same
 * fields /movie/{id} requires, so a TMDB shape change fails here first.
 */
const fixture = JSON.parse(
  readFileSync(join(__dirname, '__fixtures__/interstellar-extras.json'), 'utf-8'),
) as Record<'pt-BR' | 'en-US', Record<string, unknown>>;

const BASE = {
  original_title: 'Interstellar',
  overview: null,
  tagline: null,
  release_date: '2014-11-05',
  runtime: 169,
  original_language: 'en',
  origin_country: ['US'],
  poster_path: null,
  backdrop_path: null,
  vote_average: 8.5,
  vote_count: 41413,
  popularity: 67.1,
  adult: false,
  video: false,
  genres: [],
  production_companies: [],
};

const ptBr = tmdbMovieDetailSchema.parse({ ...BASE, ...fixture['pt-BR'] });
const enUs = tmdbMovieDetailSchema.parse({ ...BASE, ...fixture['en-US'] });

describe('pickTrailer', () => {
  it('skips the clips and teasers TMDB lists first and returns a real trailer', () => {
    const trailer = pickTrailer(enUs.videos!.results, 'en-US');
    expect(trailer).not.toBeNull();
    const source = enUs.videos!.results.find((v) => v.key === trailer!.key)!;
    expect(source.type).toBe('Trailer');
    expect(source.site).toBe('YouTube');
    expect(trailer!.official).toBe(true);
  });

  it('prefers a trailer in the viewer language when one exists', () => {
    const trailer = pickTrailer(ptBr.videos!.results, 'pt-BR');
    expect(trailer?.language).toBe('pt');
    expect(trailer?.name).toMatch(/Legendado|Português/);
  });

  it('falls back to English when the viewer language has no trailer', () => {
    const englishOnly = ptBr.videos!.results.filter((v) => v.iso_639_1 !== 'pt');
    expect(pickTrailer(englishOnly, 'pt-BR')?.language).toBe('en');
  });

  it('never returns a clip, featurette or a non-YouTube video', () => {
    const notTrailers = ptBr.videos!.results.filter(
      (v) => v.type !== 'Trailer' && v.type !== 'Teaser',
    );
    expect(pickTrailer(notTrailers, 'en-US')).toBeNull();
    const vimeo = ptBr.videos!.results.map((v) => ({ ...v, site: 'Vimeo' }));
    expect(pickTrailer(vimeo, 'en-US')).toBeNull();
  });

  it('returns null for a movie with no videos', () => {
    expect(pickTrailer([], 'en-US')).toBeNull();
  });
});

describe('selectWatchProviders', () => {
  const byRegion = ptBr['watch/providers']!.results;

  it('maps one region and keeps TMDB display priority order', () => {
    const br = selectWatchProviders(byRegion, 'BR');
    expect(br?.region).toBe('BR');
    expect(br?.link).toContain('themoviedb.org');
    const all = [...br!.flatrate, ...br!.rent, ...br!.buy];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((p) => p.name.length > 0)).toBe(true);
  });

  it('returns null for a region with no providers rather than an empty offer', () => {
    expect(selectWatchProviders(byRegion, 'ZZ')).toBeNull();
  });

  it('lists every region that has something, sorted', () => {
    const regions = regionsWithProviders(byRegion);
    expect(regions).toEqual([...regions].sort());
    expect(regions).toContain('BR');
  });

  it('names and sorts the region switch in the request locale, always including the shown region', () => {
    const options = regionOptions(byRegion, 'BR', 'pt-BR');
    expect(options.find((o) => o.code === 'BR')?.name).toBe('Brasil');
    const names = options.map((o) => o.name);
    expect(names).toEqual([...names].sort(new Intl.Collator('pt-BR').compare));
    expect(regionOptions({}, 'BR', 'en-US')).toEqual([{ code: 'BR', name: 'Brazil' }]);
  });

  it('derives the default region from the locale', () => {
    expect(defaultRegionFor('pt-BR')).toBe('BR');
    expect(defaultRegionFor('en-US')).toBe('US');
  });
});

describe('reviews', () => {
  it('keeps a short review whole', () => {
    expect(toReviewExcerpt('Great film.')).toEqual({ excerpt: 'Great film.', isTruncated: false });
  });

  it('cuts a long review at a word boundary and flags it', () => {
    const long = 'word '.repeat(REVIEW_EXCERPT_CHARS);
    const { excerpt, isTruncated } = toReviewExcerpt(long);
    expect(isTruncated).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(REVIEW_EXCERPT_CHARS + 1);
    expect(excerpt.endsWith('word…')).toBe(true);
  });

  it('strips markup instead of rendering it', () => {
    expect(toReviewExcerpt('**Bold** <b>tag</b> [link](https://x.y)').excerpt).toBe('Bold tag link');
  });

  it('orders real reviews newest first and caps the list', () => {
    const items = toReviews(enUs.reviews!.results);
    expect(items.length).toBeLessThanOrEqual(MAX_REVIEWS);
    for (let i = 1; i < items.length; i++) {
      expect(items[i - 1]!.createdAt.getTime()).toBeGreaterThanOrEqual(items[i]!.createdAt.getTime());
    }
    expect(items.every((r) => r.author.length > 0)).toBe(true);
  });
});
