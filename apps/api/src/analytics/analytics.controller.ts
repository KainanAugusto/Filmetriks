import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  analyticsGenresQuerySchema,
  countriesQuerySchema,
  countryCodeSchema,
  countryDetailQuerySchema,
  languagesQuerySchema,
  movieLocaleQuerySchema,
  releasesPerYearQuerySchema,
  type AnalyticsGenresQuery,
  type CountriesQuery,
  type CountryDetailQuery,
  type LanguagesQuery,
  type MovieLocaleQuery,
  type ReleasesPerYearQuery,
} from 'shared';

import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AnalyticsService } from './analytics.service';

/** Spec: docs/04-API-CONTRATO.md. `Cache-Control` mirrors each route's server-side TTL. */
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @Header('Cache-Control', 'public, max-age=600')
  overview(
    @Query(new ZodValidationPipe(movieLocaleQuerySchema)) query: MovieLocaleQuery,
  ) {
    return this.analytics.overview(query.locale);
  }

  @Get('genres')
  @Header('Cache-Control', 'public, max-age=3600')
  genres(
    @Query(new ZodValidationPipe(analyticsGenresQuerySchema)) query: AnalyticsGenresQuery,
  ) {
    return this.analytics.genres(query);
  }

  @Get('languages')
  @Header('Cache-Control', 'public, max-age=86400')
  languages(@Query(new ZodValidationPipe(languagesQuerySchema)) query: LanguagesQuery) {
    return this.analytics.languages(query.locale);
  }

  @Get('releases-per-year')
  @Header('Cache-Control', 'public, max-age=86400')
  releasesPerYear(
    @Query(new ZodValidationPipe(releasesPerYearQuerySchema)) query: ReleasesPerYearQuery,
  ) {
    return this.analytics.releasesPerYear(query.fromYear, query.toYear);
  }

  @Get('countries')
  @Header('Cache-Control', 'public, max-age=86400')
  countries(@Query(new ZodValidationPipe(countriesQuerySchema)) query: CountriesQuery) {
    return this.analytics.countries(query.locale, query.limit);
  }

  @Get('countries/:code')
  @Header('Cache-Control', 'public, max-age=3600')
  countryDetail(
    @Param('code', new ZodValidationPipe(countryCodeSchema)) code: string,
    @Query(new ZodValidationPipe(countryDetailQuerySchema)) query: CountryDetailQuery,
  ) {
    return this.analytics.countryDetail(code, query.locale);
  }
}
