import { Controller, Get, Header, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  compareQuerySchema,
  movieLocaleQuerySchema,
  movieSearchQuerySchema,
  movieSimilarQuerySchema,
  regionQuerySchema,
  type CompareQuery,
  type MovieLocaleQuery,
  type MovieSearchQuery,
  type MovieSimilarQuery,
  type RegionQuery,
} from 'shared';

import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { MoviesService } from './movies.service';

/**
 * Spec: docs/04-API-CONTRATO.md. Route order matters: the literal segments
 * (`search`, `now-playing`, `trending`, `compare`) must be declared before
 * `:id`, or Express would try to parse them as a movie id.
 *
 * `Cache-Control` mirrors each route's server-side TTL (docs/04, "Convenções").
 */
@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get('search')
  @Header('Cache-Control', 'public, max-age=300')
  search(@Query(new ZodValidationPipe(movieSearchQuerySchema)) query: MovieSearchQuery) {
    return this.movies.search(query.q, query.page, query.locale);
  }

  @Get('now-playing')
  @Header('Cache-Control', 'public, max-age=3600')
  nowPlaying(@Query(new ZodValidationPipe(regionQuerySchema)) query: RegionQuery) {
    return this.movies.getNowPlaying(query.locale, query.region);
  }

  @Get('trending')
  @Header('Cache-Control', 'public, max-age=1800')
  trending(@Query(new ZodValidationPipe(movieLocaleQuerySchema)) query: MovieLocaleQuery) {
    return this.movies.getTrending(query.locale);
  }

  @Get('compare')
  @Header('Cache-Control', 'public, max-age=1800')
  compare(@Query(new ZodValidationPipe(compareQuerySchema)) query: CompareQuery) {
    return this.movies.compare(query.ids, query.locale);
  }

  @Get(':id')
  @Header('Cache-Control', 'public, max-age=1800')
  getById(
    @Param('id', ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(movieLocaleQuerySchema)) query: MovieLocaleQuery,
  ) {
    return this.movies.getById(id, query.locale);
  }

  @Get(':id/score')
  @Header('Cache-Control', 'public, max-age=1800')
  getScore(@Param('id', ParseIntPipe) id: number) {
    return this.movies.getScore(id);
  }

  @Get(':id/similar')
  @Header('Cache-Control', 'public, max-age=3600')
  getSimilar(
    @Param('id', ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(movieSimilarQuerySchema)) query: MovieSimilarQuery,
  ) {
    return this.movies.getSimilar(id, query.limit, query.locale);
  }

  @Get(':id/extras')
  @Header('Cache-Control', 'public, max-age=3600')
  getExtras(
    @Param('id', ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(regionQuerySchema)) query: RegionQuery,
  ) {
    return this.movies.getExtras(id, query.locale, query.region);
  }
}
