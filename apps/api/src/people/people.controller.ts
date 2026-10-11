import { Controller, Get, Header, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  personLocaleQuerySchema,
  personSearchQuerySchema,
  type PersonLocaleQuery,
  type PersonSearchQuery,
} from 'shared';

import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PeopleService } from './people.service';

/** Spec: docs/04-API-CONTRATO.md. `search` is declared before `:id` for the same reason as in MoviesController. */
@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get('search')
  @Header('Cache-Control', 'public, max-age=300')
  search(
    @Query(new ZodValidationPipe(personSearchQuerySchema)) query: PersonSearchQuery,
  ) {
    return this.people.search(query.q, query.page, query.locale);
  }

  @Get(':id')
  @Header('Cache-Control', 'public, max-age=3600')
  getPerson(
    @Param('id', ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(personLocaleQuerySchema)) query: PersonLocaleQuery,
  ) {
    return this.people.getPerson(id, query.locale);
  }
}
