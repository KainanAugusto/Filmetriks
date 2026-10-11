import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { SEARCH_MAX_PAGE, type Locale, type PersonDetail, type PersonSearchResponse } from 'shared';

import { problems } from '../common/problem-details';
import { PERSON_MIN_VOTE_COUNT } from '../intelligence/constants';
import type { Reference } from '../reference/reference.math';
import { ReferenceService } from '../reference/reference.service';
import { listItemFields, scoreMovie } from '../reference/scoring';
import { TmdbClientService, TmdbHttpError } from '../tmdb/tmdb-client.service';
import type {
  TmdbPersonCastCredit,
  TmdbPersonCrewCredit,
  TmdbPersonDetail,
  TmdbPersonMovieCredits,
} from '../tmdb/tmdb.types';
import { computeCareerStats, type CreditInput } from './career-stats.calculator';

const PASSTHROUGH_TTL_MS = 60 * 60 * 1000;
const SEARCH_TTL_MS = 5 * 60 * 1000;
const DIRECTOR_JOB = 'Director';
const KNOWN_FOR_MAX = 3;

function toCreditInput(
  credit: TmdbPersonCastCredit | TmdbPersonCrewCredit,
): CreditInput {
  return {
    movieId: credit.id,
    title: credit.title,
    releaseDate: credit.release_date,
    voteAverage: credit.vote_average,
    voteCount: credit.vote_count,
    genreIds: credit.genre_ids,
  };
}

function toTmdbUnavailable(error: unknown): never {
  throw problems.tmdbUnavailable(
    error instanceof Error ? error.message : undefined,
  );
}

/**
 * Entirely TMDB passthrough (docs/01-ARQUITETURA.md): one request brings
 * the person and their whole filmography. `stats`, `timeline` and the
 * Filmetriks Score of each credit are computed from that response — every
 * credit carries the vote/popularity fields a score needs — never stored.
 */
@Injectable()
export class PeopleService {
  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly reference: ReferenceService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async search(q: string, page: number, locale: Locale): Promise<PersonSearchResponse> {
    return this.cache.wrap(
      `people-search:${locale}:${page}:${q.toLowerCase()}`,
      async (): Promise<PersonSearchResponse> => {
        const res = await this.tmdb
          .searchPeople(q, page, locale)
          .catch(toTmdbUnavailable);
        return {
          page: res.page,
          totalPages: Math.min(res.total_pages, SEARCH_MAX_PAGE),
          totalResults: res.total_results,
          results: res.results
            .filter((p) => !p.adult)
            .map((p) => ({
              id: p.id,
              name: p.name,
              profilePath: p.profile_path,
              knownForDepartment: p.known_for_department,
              knownFor: p.known_for
                .filter((k) => k.media_type === 'movie' && k.title)
                .map((k) => k.title!)
                .slice(0, KNOWN_FOR_MAX),
            })),
        };
      },
      SEARCH_TTL_MS,
    );
  }

  async getPerson(id: number, locale: Locale): Promise<PersonDetail> {
    return this.cache.wrap(
      `person:${locale}:${id}`,
      async (): Promise<PersonDetail> => {
        // Both legs of this Promise.all hit TMDB and must convert a raw
        // Error (including "no credentials configured") into our RFC 7807
        // shape — an unhandled rejection from either one otherwise reaches
        // the global filter as a generic 500, not our 503 tmdb-unavailable.
        const [detail, genres] = await Promise.all([
          this.tmdb
            .getPersonDetails(id, {
              language: locale,
              append: ['movie_credits', 'translations'],
            })
            .catch((error: unknown) => {
              if (error instanceof TmdbHttpError && error.status === 404) {
                throw problems.personNotFound(id);
              }
              return toTmdbUnavailable(error);
            }),
          this.tmdb.getGenres(locale).catch(toTmdbUnavailable),
        ]);

        const genreNameById = new Map(genres.genres.map((g) => [g.id, g.name]));

        const castCredits = (detail.movie_credits?.cast ?? []).map(toCreditInput);
        const directorCredits = (detail.movie_credits?.crew ?? [])
          .filter((c) => c.job === DIRECTOR_JOB)
          .map(toCreditInput);

        const stats = computeCareerStats(castCredits, directorCredits);
        const ref = await this.reference.get();
        const timeline = buildTimeline(detail.movie_credits, ref, new Date());

        return {
          id: detail.id,
          name: detail.name,
          profilePath: detail.profile_path,
          knownForDepartment: detail.known_for_department,
          biography: detail.biography,
          biographyFallback: biographyFallback(detail, locale),
          birthday: detail.birthday ?? null,
          deathday: detail.deathday ?? null,
          placeOfBirth: detail.place_of_birth ?? null,
          stats: {
            asCast: stats.asCast,
            asDirector: stats.asDirector,
            topGenres: stats.topGenres.map((g) => ({
              id: g.id,
              name: genreNameById.get(g.id) ?? '',
              count: g.count,
              averageRating: g.averageRating,
            })),
            activeYears: stats.activeYears,
          },
          timeline,
          careerPoints: timeline
            .filter((entry) => entry.voteCount >= PERSON_MIN_VOTE_COUNT)
            .map(({ id, title, year, voteAverage, voteCount, role }) => ({
              id,
              title,
              year,
              voteAverage,
              voteCount,
              role,
            })),
        };
      },
      PASSTHROUGH_TTL_MS,
    );
  }
}

/** The en-US biography when the requested locale has none (docs/07-I18N.md) — the same rule as a movie's synopsis. */
function biographyFallback(
  detail: TmdbPersonDetail,
  locale: Locale,
): PersonDetail['biographyFallback'] {
  if (detail.biography || locale === 'en-US') return null;
  const english = detail.translations?.translations.find(
    (t) => t.iso_639_1 === 'en' && t.iso_3166_1 === 'US',
  );
  const text = english?.data.biography;
  return text ? { locale: 'en-US', text } : null;
}

/** Chronological — docs/06-PAGINAS-E-UX.md's career timeline reads oldest to newest. Credits with no release date are dropped: a timeline entry needs a year to place it. */
function buildTimeline(
  movieCredits: TmdbPersonMovieCredits | undefined,
  ref: Reference,
  now: Date,
): PersonDetail['timeline'] {
  if (!movieCredits) return [];

  const castEntries = movieCredits.cast.map((c) => ({
    credit: c as TmdbPersonCastCredit | TmdbPersonCrewCredit,
    role: 'CAST' as const,
    character: c.character,
  }));
  const directorEntries = movieCredits.crew
    .filter((c) => c.job === DIRECTOR_JOB)
    .map((c) => ({ credit: c, role: 'DIRECTOR' as const, character: '' }));

  return [...castEntries, ...directorEntries]
    .flatMap(({ credit, role, character }) => {
      const year = credit.release_date?.getUTCFullYear();
      if (year === undefined) return [];
      return [
        {
          id: credit.id,
          title: credit.title,
          year,
          voteAverage: credit.vote_average,
          voteCount: credit.vote_count,
          posterPath: credit.poster_path,
          role,
          character,
          filmetriksScore:
            scoreMovie(listItemFields(credit), ref, now).breakdown?.filmetriksScore ?? null,
        },
      ];
    })
    .sort((a, b) => a.year - b.year);
}
