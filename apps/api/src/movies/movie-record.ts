import { DEFAULT_LOCALE, type Locale, type OverviewFallback } from 'shared';

import { SIMILARITY_CAST_DEPTH } from '../intelligence/constants';
import type { TmdbMovieDetail } from '../tmdb/tmdb.types';

/** Cast positions kept — the movie page shows 10, similarity reads the top 5. */
const KEPT_CAST = 10;

interface LocalizedText {
  title: string | null;
  overview: string | null;
  tagline: string | null;
}

/**
 * Everything the app reads about one movie, reduced from a single TMDB
 * request (`append_to_response=credits,keywords,translations`) to a few KB.
 * Locale-independent on purpose: both locales' text travel in `text`, genre
 * names are resolved at read time — so one cached record serves every
 * locale, and a raw 100+ KB payload is never what the cache holds.
 */
export interface MovieRecord {
  id: number;
  /** Canonical en-US title. */
  title: string;
  originalTitle: string;
  originalLanguage: string;
  originCountry: string[];
  releaseDate: Date | null;
  runtime: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  adult: boolean;
  video: boolean;
  genreIds: number[];
  text: Record<Locale, LocalizedText>;
  cast: Array<{ id: number; name: string; character: string; profilePath: string | null; order: number }>;
  directors: Array<{ id: number; name: string; profilePath: string | null }>;
  keywords: Array<{ id: number; name: string }>;
  companies: Array<{ id: number; name: string }>;
}

function translation(detail: TmdbMovieDetail, language: string, region: string): LocalizedText {
  const entry = detail.translations?.translations.find(
    (t) => t.iso_639_1 === language && t.iso_3166_1 === region,
  );
  return {
    title: entry?.data.title ?? null,
    overview: entry?.data.overview ?? null,
    tagline: entry?.data.tagline ?? null,
  };
}

/** Pure: a full en-US detail payload → the compact record. */
export function toMovieRecord(detail: TmdbMovieDetail): MovieRecord {
  const cast = (detail.credits?.cast ?? [])
    .filter((c) => c.order < KEPT_CAST)
    .sort((a, b) => a.order - b.order);

  return {
    id: detail.id,
    title: detail.title,
    originalTitle: detail.original_title,
    originalLanguage: detail.original_language,
    originCountry: detail.origin_country,
    releaseDate: detail.release_date,
    runtime: detail.runtime,
    posterPath: detail.poster_path,
    backdropPath: detail.backdrop_path,
    voteAverage: detail.vote_average,
    voteCount: detail.vote_count,
    popularity: detail.popularity,
    adult: detail.adult,
    video: detail.video,
    genreIds: detail.genres.map((g) => g.id),
    text: {
      // The base fields of an en-US request *are* the en-US text.
      'en-US': { title: detail.title, overview: detail.overview, tagline: detail.tagline },
      'pt-BR': translation(detail, 'pt', 'BR'),
    },
    cast: cast.map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
      order: c.order,
    })),
    directors: (detail.credits?.crew ?? [])
      .filter((c) => c.job === 'Director')
      .map((d) => ({ id: d.id, name: d.name, profilePath: d.profile_path })),
    keywords: (detail.keywords?.keywords ?? []).map((k) => ({ id: k.id, name: k.name })),
    companies: detail.production_companies.map((c) => ({ id: c.id, name: c.name })),
  };
}

/**
 * The one rule for which title a movie shows in a locale (docs/07-I18N.md):
 * the locale's own title; else the original when the movie was made in that
 * language (TMDB leaves that translation blank — *Cidade de Deus* has an
 * empty pt-BR title); else the English title, acceptable unlabelled.
 */
export function localizedTitle(record: MovieRecord, locale: Locale): string {
  const own = record.text[locale].title;
  if (own) return own;
  if (record.originalLanguage === locale.slice(0, 2)) return record.originalTitle;
  return record.text[DEFAULT_LOCALE].title ?? record.title;
}

/**
 * Synopsis in the locale, or null — never the English text in its place.
 * The English one travels separately as a labelled fallback (docs/07-I18N.md).
 */
export function localizedOverview(
  record: MovieRecord,
  locale: Locale,
): { overview: string | null; fallback: OverviewFallback | null } {
  const overview = record.text[locale].overview;
  if (overview || locale === DEFAULT_LOCALE) return { overview, fallback: null };
  const english = record.text[DEFAULT_LOCALE].overview;
  return { overview: null, fallback: english ? { locale: DEFAULT_LOCALE, text: english } : null };
}

/** Top-billed cast for similarity (`order < SIMILARITY_CAST_DEPTH`). */
export function topCast(record: MovieRecord): MovieRecord['cast'] {
  return record.cast.filter((c) => c.order < SIMILARITY_CAST_DEPTH);
}
