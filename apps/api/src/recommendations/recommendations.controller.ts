import { Body, Controller, Post, Query } from '@nestjs/common';
import {
  movieLocaleQuerySchema,
  recommendationRequestSchema,
  type MovieLocaleQuery,
  type RecommendationRequest,
} from 'shared';

import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RecommendationsService } from './recommendations.service';

/** Spec: docs/04-API-CONTRATO.md. */
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Post()
  recommend(
    @Body(new ZodValidationPipe(recommendationRequestSchema)) body: RecommendationRequest,
    @Query(new ZodValidationPipe(movieLocaleQuerySchema)) query: MovieLocaleQuery,
  ) {
    return this.recommendations.getRecommendations(body.movieIds, query.locale);
  }
}
