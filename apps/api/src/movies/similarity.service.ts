import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';

import {
  ELIGIBILITY_MIN_VOTE_COUNT,
  SIMILARITY_CANDIDATES_PER_SOURCE,
  SIMILARITY_KEYWORDS_QUERIED,
} from '../intelligence/constants';
import { calculateQuality, isEligible } from '../intelligence/score/score.calculator';
import {
  calculateSimilarity,
  type SimilarityFeatures,
} from '../intelligence/similarity/similarity.calculator';
import type { Reference } from '../reference/reference.math';
import { ReferenceService } from '../reference/reference.service';
import { TmdbClientService } from '../tmdb/tmdb-client.service';
import { topCast, type MovieRecord } from './movie-record';
import { MovieRecordsService } from './movie-records.service';

const SIMILARITY_TTL_MS = 24 * 60 * 60 * 1000;

/** A scored neighbour, locale-independent — genre names are resolved when it's shown. */
export interface SimilarityRow {
  similarId: number;
  score: number;
  shared: { genreIds: number[]; keywords: string[]; director: string | null; cast: string[] };
}

/**
 * Rule 2 features from a movie record. Genres are keyed by id with the id
 * as the "name", so the explanation stays locale-free until it's displayed.
 */
export function featuresOf(record: MovieRecord, ref: Reference): SimilarityFeatures {
  const year = record.releaseDate?.getUTCFullYear();
  return {
    genres: new Map(record.genreIds.map((id) => [id, String(id)])),
    keywords: new Map(record.keywords.map((k) => [k.id, k.name])),
    cast: new Map(topCast(record).map((c) => [c.id, c.name])),
    directors: new Map(record.directors.map((d) => [d.id, d.name])),
    companies: new Map(record.companies.map((c) => [c.id, c.name])),
    decade: year !== undefined ? Math.floor(year / 10) : 0,
    qualityScore: calculateQuality(record.voteAverage, record.voteCount, ref.meanVoteAverage, ref.m),
  };
}

function interleave(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]!);
    if (i < b.length) out.push(b[i]!);
  }
  return out;
}

/**
 * Rule 2, live (docs/02-REGRAS-DE-NEGOCIO.md). Candidates come from two
 * TMDB lists — the movie's recommendations (co-preference) and eligible
 * movies sharing its keywords (thematic) — and every candidate is then
 * scored by our own explainable formula. TMDB's order never decides the
 * ranking; it only decides who gets measured.
 */
@Injectable()
export class SimilarityService {
  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly records: MovieRecordsService,
    private readonly reference: ReferenceService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  rowsFor(id: number): Promise<SimilarityRow[]> {
    return this.cache.wrap(`similar:${id}`, () => this.compute(id), SIMILARITY_TTL_MS);
  }

  private async compute(id: number): Promise<SimilarityRow[]> {
    const [target, ref] = await Promise.all([this.records.get(id), this.reference.get()]);
    const candidates = await this.records.getSome(await this.candidateIds(target));
    const targetFeatures = featuresOf(target, ref);

    return candidates
      .filter((candidate) => candidate.id !== id && isEligible(candidate))
      .map((candidate) => {
        const { score, sharedFeatures } = calculateSimilarity(
          targetFeatures,
          featuresOf(candidate, ref),
        );
        return {
          similarId: candidate.id,
          score,
          shared: {
            genreIds: sharedFeatures.genres.map(Number),
            keywords: sharedFeatures.keywords,
            director: sharedFeatures.director,
            cast: sharedFeatures.cast,
          },
        };
      })
      .sort((a, b) => b.score - a.score || a.similarId - b.similarId);
  }

  private async candidateIds(target: MovieRecord): Promise<number[]> {
    const keywordIds = target.keywords.slice(0, SIMILARITY_KEYWORDS_QUERIED).map((k) => k.id);

    const [recommended, sharingKeywords] = await Promise.all([
      this.tmdb.getRecommendations(target.id, 'en-US').catch(() => null),
      keywordIds.length > 0
        ? this.tmdb
            .discoverMovies({
              page: 1,
              withAnyKeywords: keywordIds,
              voteCountGte: ELIGIBILITY_MIN_VOTE_COUNT,
              sortBy: 'vote_count.desc',
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const fromRecommendations = (recommended?.results ?? [])
      .filter((m) => m.vote_count >= ELIGIBILITY_MIN_VOTE_COUNT && m.id !== target.id)
      .map((m) => m.id)
      .slice(0, SIMILARITY_CANDIDATES_PER_SOURCE);
    const fromKeywords = (sharingKeywords?.results ?? [])
      .filter((m) => m.id !== target.id)
      .map((m) => m.id)
      .slice(0, SIMILARITY_CANDIDATES_PER_SOURCE);

    return [...new Set(interleave(fromRecommendations, fromKeywords))];
  }
}
