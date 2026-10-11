import type { SharedFeatures } from 'shared';

/**
 * Pure aggregator implementing Rule 3 (docs/02-REGRAS-DE-NEGOCIO.md).
 * No I/O — `RecommendationsService` gathers each pick's scored neighbours
 * (Rule 2, computed live), this turns them into ranked, explained candidates. Same convention
 * as `intelligence/`'s calculators (docs/09-CONVENCOES.md): entry → exit,
 * nothing else, cheap to test.
 */

export interface NeighborRow {
  pickId: number;
  candidateId: number;
  score: number;
  sharedFeatures: SharedFeatures;
}

/** A reason kept as data — its kind and the shown value (already in the request's locale). */
export interface ReasonToken {
  type: 'genre' | 'keyword' | 'director' | 'cast';
  value: string;
}

export interface AggregatedRecommendation {
  candidateId: number;
  /** Sum of similarity scores across contributing picks — never an average (Rule 3: rewards breadth). */
  matchScore: number;
  matchPercent: number;
  /** Pick ids that pulled this candidate in, strongest contribution first. */
  becauseOf: number[];
  /** Most frequent shared features across contributing picks, most frequent first. */
  reasons: ReasonToken[];
}

function reasonKey(token: ReasonToken): string {
  return `${token.type}:${token.value}`;
}

function tokensOf(features: SharedFeatures): ReasonToken[] {
  const tokens: ReasonToken[] = features.genres.map((value) => ({ type: 'genre', value }));
  for (const keyword of features.keywords) tokens.push({ type: 'keyword', value: keyword });
  if (features.director) tokens.push({ type: 'director', value: features.director });
  for (const member of features.cast) tokens.push({ type: 'cast', value: member });
  return tokens;
}

interface CandidateAccumulator {
  candidateId: number;
  matchScore: number;
  /** Insertion order preserved (Map), each entry the (pickId, score) pair that contributed. */
  contributions: Map<number, number>;
  reasonCounts: Map<string, { token: ReasonToken; count: number }>;
}

/**
 * Steps 1–4 of Rule 3: sum similarity across the user's picks, drop the
 * picks themselves, rank descending, cut to `maxResults`. `matchPercent` is
 * step 5, `reasons` is step 6 — the most frequent shared features across the
 * contributing rows, capped at `maxReasons`.
 */
export function aggregateRecommendations(
  picks: number[],
  rows: NeighborRow[],
  opts: { maxResults: number; maxReasons: number },
): AggregatedRecommendation[] {
  const pickSet = new Set(picks);
  const byCandidate = new Map<number, CandidateAccumulator>();

  for (const row of rows) {
    if (pickSet.has(row.candidateId)) continue; // Rule 3, step 3.

    let acc = byCandidate.get(row.candidateId);
    if (!acc) {
      acc = {
        candidateId: row.candidateId,
        matchScore: 0,
        contributions: new Map(),
        reasonCounts: new Map(),
      };
      byCandidate.set(row.candidateId, acc);
    }

    acc.matchScore += row.score;
    acc.contributions.set(row.pickId, (acc.contributions.get(row.pickId) ?? 0) + row.score);

    for (const token of tokensOf(row.sharedFeatures)) {
      const key = reasonKey(token);
      const existing = acc.reasonCounts.get(key);
      if (existing) existing.count++;
      else acc.reasonCounts.set(key, { token, count: 1 });
    }
  }

  return Array.from(byCandidate.values())
    .sort((a, b) => b.matchScore - a.matchScore || a.candidateId - b.candidateId)
    .slice(0, opts.maxResults)
    .map((acc) => ({
      candidateId: acc.candidateId,
      matchScore: acc.matchScore,
      matchPercent: Math.round((acc.matchScore / picks.length) * 100),
      becauseOf: Array.from(acc.contributions.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([pickId]) => pickId),
      reasons: Array.from(acc.reasonCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, opts.maxReasons)
        .map((entry) => entry.token),
    }));
}
