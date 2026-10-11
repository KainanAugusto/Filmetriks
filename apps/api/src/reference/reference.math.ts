/**
 * Pure math of the daily statistical reference (docs/02-REGRAS-DE-NEGOCIO.md,
 * "Referência estatística"). The reference is a handful of exact counts and
 * sorted samples read from TMDB — never a copy of the catalogue — and these
 * functions turn it into the two percentiles and the mean Rule 1 needs.
 *
 * No I/O, no clock: `reference.service.ts` fetches, this computes.
 */

/** `count(vote_count >= threshold)` among eligible movies. Ascending threshold, non-increasing count. */
export interface VoteCountKnot {
  threshold: number;
  atLeast: number;
}

/** The movie at `rank` (1 = most popular) among eligible movies has this popularity. */
export interface PopularityKnot {
  rank: number;
  popularity: number;
}

/** Eligible movies with `from <= vote_average < to`. */
export interface RatingBin {
  from: number;
  to: number;
  count: number;
}

export interface Reference {
  computedAt: Date;
  /** Eligible movies (Rule 4) that day — `N`. */
  movieCount: number;
  /** `C` — mean vote_average of the eligible set, from `ratingBins`. */
  meanVoteAverage: number;
  /** `m` (Rule 1). */
  m: number;
  voteCountKnots: VoteCountKnot[];
  popularityKnots: PopularityKnot[];
  ratingBins: RatingBin[];
}

const POPULARITY_EPSILON = 1e-3;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * `C` from a rating histogram: each bin's movies counted at the bin's
 * midpoint. With 0.1-wide bins over the dense 6–8 range the error is a
 * few thousandths of a point — and the bins are shown with the result.
 */
export function meanFromBins(bins: readonly RatingBin[]): number {
  let weighted = 0;
  let total = 0;
  for (const bin of bins) {
    weighted += ((bin.from + bin.to) / 2) * bin.count;
    total += bin.count;
  }
  return total === 0 ? 0 : weighted / total;
}

/** Histogram from `count(vote_average >= edge)` at ascending edges; the last edge closes the top bin. */
export function binsFromAtLeast(
  edges: readonly number[],
  atLeast: readonly number[],
): RatingBin[] {
  const bins: RatingBin[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    bins.push({
      from: edges[i]!,
      to: Math.min(edges[i + 1]!, 10),
      count: Math.max(0, atLeast[i]! - atLeast[i + 1]!),
    });
  }
  return bins;
}

/**
 * Movies with at least `votes` votes, interpolated between knots. Log-log
 * between two non-zero knots (vote counts are a power-law tail); linear
 * into a zero knot, where a log is undefined.
 */
export function countWithAtLeast(
  votes: number,
  knots: readonly VoteCountKnot[],
  movieCount: number,
): number {
  if (knots.length === 0) return 0;
  if (votes <= knots[0]!.threshold) return movieCount;

  for (let i = 0; i < knots.length - 1; i++) {
    const lo = knots[i]!;
    const hi = knots[i + 1]!;
    if (votes > hi.threshold) continue;
    if (hi.atLeast === 0 || lo.atLeast === 0) {
      const t = (votes - lo.threshold) / (hi.threshold - lo.threshold);
      return lerp(lo.atLeast, hi.atLeast, t);
    }
    const t =
      (Math.log(votes) - Math.log(lo.threshold)) /
      (Math.log(hi.threshold) - Math.log(lo.threshold));
    return Math.exp(lerp(Math.log(lo.atLeast), Math.log(hi.atLeast), t));
  }
  return knots[knots.length - 1]!.atLeast;
}

/**
 * Rule 1's `E`: the share of eligible movies with at most this many votes.
 * Ranking by `ln(1 + votes)` and by votes is the same order, so the
 * percentile is the same; the log only matters for drawing the curve.
 */
export function engagementPercentile(
  voteCount: number,
  ref: Pick<Reference, 'movieCount' | 'voteCountKnots'>,
): number {
  if (ref.movieCount === 0) return 0;
  const moreVoted = countWithAtLeast(voteCount + 1, ref.voteCountKnots, ref.movieCount);
  return clamp01((ref.movieCount - moreVoted) / ref.movieCount);
}

/**
 * Movies strictly more popular than `popularity`, interpolated on the rank
 * knots in log-popularity (popularity is heavy-tailed: the top ten span
 * more range than the bottom twenty thousand).
 */
export function countMorePopular(
  popularity: number,
  knots: readonly PopularityKnot[],
  movieCount: number,
): number {
  if (knots.length === 0) return 0;
  const first = knots[0]!;
  if (popularity >= first.popularity) return Math.max(0, first.rank - 1);

  const log = (p: number) => Math.log(p + POPULARITY_EPSILON);
  for (let i = 0; i < knots.length - 1; i++) {
    const hi = knots[i]!;
    const lo = knots[i + 1]!;
    if (popularity < lo.popularity) continue;
    const span = log(hi.popularity) - log(lo.popularity);
    const t = span === 0 ? 0 : (log(hi.popularity) - log(popularity)) / span;
    return lerp(hi.rank - 1, lo.rank - 1, t);
  }
  return Math.max(0, movieCount - 1);
}

/** Rule 1's `M`: the share of eligible movies at most this popular. */
export function momentumPercentile(
  popularity: number,
  ref: Pick<Reference, 'movieCount' | 'popularityKnots'>,
): number {
  if (ref.movieCount === 0) return 0;
  const morePopular = countMorePopular(popularity, ref.popularityKnots, ref.movieCount);
  return clamp01((ref.movieCount - morePopular) / ref.movieCount);
}

/**
 * Sorted-page samples → clean knots. TMDB's `sort_by=popularity` order is
 * not perfectly consistent with the popularity it displays (page 1 of
 * 2026-10-08 listed 927.2 before 957.9), so the sequence is made
 * non-increasing by rank and duplicate ranks are merged.
 */
export function normalizePopularityKnots(samples: readonly PopularityKnot[]): PopularityKnot[] {
  const byRank = new Map<number, number>();
  for (const s of samples) {
    if (s.rank < 1 || !Number.isFinite(s.popularity)) continue;
    byRank.set(s.rank, Math.max(byRank.get(s.rank) ?? -Infinity, s.popularity));
  }
  const sorted = [...byRank.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rank, popularity]) => ({ rank, popularity }));
  for (let i = 1; i < sorted.length; i++) {
    sorted[i]!.popularity = Math.min(sorted[i]!.popularity, sorted[i - 1]!.popularity);
  }
  return sorted;
}

/** `count` points evenly spaced in log between `min` and `max`, inclusive. */
export function logSpace(min: number, max: number, count: number): number[] {
  const lo = Math.log(Math.max(min, POPULARITY_EPSILON));
  const hi = Math.log(Math.max(max, min + POPULARITY_EPSILON));
  return Array.from({ length: count }, (_, i) =>
    Math.exp(lo + ((hi - lo) * i) / Math.max(1, count - 1)),
  );
}
