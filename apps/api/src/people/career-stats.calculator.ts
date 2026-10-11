import {
  PERSON_MIN_MOVIES_FOR_AVERAGE,
  PERSON_MIN_VOTE_COUNT,
} from '../intelligence/constants';

/**
 * Pure functions computing career stats from a person's full TMDB
 * `movie_credits` — the only place this math happens, so /people/:id and
 * any future consumer agree on what "average rating" and "best movie" mean.
 * Spec: docs/04-API-CONTRATO.md, docs/06-PAGINAS-E-UX.md.
 */

export interface CreditInput {
  movieId: number;
  title: string;
  releaseDate: Date | null;
  voteAverage: number;
  voteCount: number;
  genreIds: readonly number[];
}

export interface BestMovie {
  id: number;
  title: string;
  voteAverage: number;
}

export interface RoleStats {
  movieCount: number;
  /** null below PERSON_MIN_MOVIES_FOR_AVERAGE eligible credits — an "average" over 1-2 movies isn't one (docs/06-PAGINAS-E-UX.md). */
  averageRating: number | null;
  /** Picked among eligible (`voteCount >= PERSON_MIN_VOTE_COUNT`) credits only — same reasoning as Rule 1's prior: a 2-vote 10.0 should not become anyone's "best movie". */
  bestMovie: BestMovie | null;
}

export interface GenreStat {
  id: number;
  count: number;
  averageRating: number;
}

export interface CareerStats {
  asCast: RoleStats | null;
  asDirector: RoleStats | null;
  topGenres: GenreStat[];
  activeYears: { from: number; to: number } | null;
}

function eligible(credits: readonly CreditInput[]): CreditInput[] {
  return credits.filter((c) => c.voteCount >= PERSON_MIN_VOTE_COUNT);
}

/** null input (no credits at all in this role) means the section doesn't exist for this person — docs/adr/0006-pagina-unica-para-pessoas.md. */
export function computeRoleStats(
  credits: readonly CreditInput[],
): RoleStats | null {
  if (credits.length === 0) return null;

  const eligibleCredits = eligible(credits);

  const averageRating =
    eligibleCredits.length >= PERSON_MIN_MOVIES_FOR_AVERAGE
      ? eligibleCredits.reduce((sum, c) => sum + c.voteAverage, 0) /
        eligibleCredits.length
      : null;

  const best = eligibleCredits.reduce<CreditInput | null>(
    (best, c) => (best === null || c.voteAverage > best.voteAverage ? c : best),
    null,
  );

  return {
    movieCount: credits.length,
    averageRating,
    bestMovie: best
      ? { id: best.movieId, title: best.title, voteAverage: best.voteAverage }
      : null,
  };
}

/** Genre counted once per movie even if the person has both a cast and a director credit on it. */
export function computeTopGenres(
  allCredits: readonly CreditInput[],
  limit = 5,
): GenreStat[] {
  const byMovie = new Map<number, CreditInput>();
  for (const credit of allCredits) byMovie.set(credit.movieId, credit);

  const agg = new Map<number, { count: number; sum: number }>();
  for (const credit of byMovie.values()) {
    for (const genreId of credit.genreIds) {
      const entry = agg.get(genreId) ?? { count: 0, sum: 0 };
      entry.count += 1;
      entry.sum += credit.voteAverage;
      agg.set(genreId, entry);
    }
  }

  return [...agg.entries()]
    .map(([id, { count, sum }]) => ({ id, count, averageRating: sum / count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function computeActiveYears(
  allCredits: readonly CreditInput[],
): { from: number; to: number } | null {
  const years = allCredits
    .map((c) => c.releaseDate?.getUTCFullYear())
    .filter((year): year is number => year !== undefined);
  if (years.length === 0) return null;
  return { from: Math.min(...years), to: Math.max(...years) };
}

export function computeCareerStats(
  castCredits: readonly CreditInput[],
  directorCredits: readonly CreditInput[],
): CareerStats {
  return {
    asCast: computeRoleStats(castCredits),
    asDirector: computeRoleStats(directorCredits),
    topGenres: computeTopGenres([...castCredits, ...directorCredits]),
    activeYears: computeActiveYears([...castCredits, ...directorCredits]),
  };
}
