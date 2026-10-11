import { Controller, Get, Header, Query } from '@nestjs/common';
import { genreListQuerySchema, type GenreListQuery } from 'shared';

import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { GenresService } from './genres.service';

@Controller('genres')
export class GenresController {
  constructor(private readonly genres: GenresService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=86400')
  list(
    @Query(new ZodValidationPipe(genreListQuerySchema)) query: GenreListQuery,
  ) {
    return this.genres.list(query.locale);
  }
}
