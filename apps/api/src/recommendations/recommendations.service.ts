import { Injectable } from '@nestjs/common';
import type { Locale, RecommendationItem } from 'shared';

import { problems } from '../common/problem-details';
import { GenresService } from '../genres/genres.service';
import {
  RECOMMEND_MAX_REASONS,
  RECOMMEND_NEIGHBORS,
  RECOMMEND_RESULTS,
} from '../intelligence/constants';
import { isEligible } from '../intelligence/score/score.calculator';
import { localizedTitle } from '../movies/movie-record';
import { MovieRecordsService } from '../movies/movie-records.service';
import { SimilarityService } from '../movies/similarity.service';
import { ReferenceService } from '../reference/reference.service';
import { scoreMovie } from '../reference/scoring';
import { aggregateRecommendations, type NeighborRow } from './recommendation.aggregator';

/**
 * Rule 3 (docs/02-REGRAS-DE-NEGOCIO.md): stateless, from the user's 3–5
 * picks to 20 ranked, explained candidates. Each pick's neighbours are its
 * live Rule 2 similarity (cached per movie, so a pick the user already
 * opened costs nothing); the ranking is the pure aggregator's.
 */
@Injectable()
export class RecommendationsService {
  constructor(
    private readonly records: MovieRecordsService,
    private readonly similarity: SimilarityService,
    private readonly reference: ReferenceService,
    private readonly genres: GenresService,
  ) {}

  async getRecommendations(movieIds: number[], locale: Locale): Promise<RecommendationItem[]> {
    const picks = await this.records.getSome(movieIds);
    const eligibleIds = new Set(picks.filter((p) => isEligible(p)).map((p) => p.id));
    const rejected = movieIds.filter((id) => !eligibleIds.has(id));
    if (rejected.length > 0) {
      throw problems.invalidRecommendationInput(
        `Not eligible for a Filmetriks Score (fewer than 100 votes, or not found): ${rejected.join(', ')}.`,
      );
    }

    const [neighbourLists, genreNames, ref] = await Promise.all([
      Promise.all(movieIds.map((id) => this.similarity.rowsFor(id))),
      this.genres.names(locale),
      this.reference.get(),
    ]);

    const rows: NeighborRow[] = neighbourLists.flatMap((list, i) =>
      list.slice(0, RECOMMEND_NEIGHBORS).map((row) => ({
        pickId: movieIds[i]!,
        candidateId: row.similarId,
        score: row.score,
        sharedFeatures: {
          genres: row.shared.genreIds.map((gid) => genreNames.get(gid) ?? '').filter(Boolean),
          keywords: row.shared.keywords,
          director: row.shared.director,
          cast: row.shared.cast,
        },
      })),
    );

    const aggregated = aggregateRecommendations(movieIds, rows, {
      maxResults: RECOMMEND_RESULTS,
      maxReasons: RECOMMEND_MAX_REASONS,
    });
    const cards = new Map(
      (await this.records.getSome(aggregated.map((a) => a.candidateId))).map((r) => [r.id, r]),
    );
    const now = new Date();

    return aggregated.flatMap((item) => {
      const record = cards.get(item.candidateId);
      if (!record) return [];
      return [
        {
          id: record.id,
          title: localizedTitle(record, locale),
          posterPath: record.posterPath,
          releaseDate: record.releaseDate,
          filmetriksScore: scoreMovie(record, ref, now).breakdown?.filmetriksScore ?? null,
          matchPercent: item.matchPercent,
          reasons: item.reasons.map((reason) => reason.value),
          becauseOf: item.becauseOf,
        },
      ];
    });
  }
}
