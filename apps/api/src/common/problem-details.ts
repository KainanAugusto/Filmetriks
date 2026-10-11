import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * RFC 7807 error responses. Spec: docs/04-API-CONTRATO.md.
 *
 * `movieNotFound` and `movieNotEligible` are deliberately distinct: the
 * second is a legitimate product state (the movie exists on TMDB but has too
 * few votes for a Filmetriks Score) that the UI explains — "out of
 * competition" — never an error screen.
 */

const BASE = 'https://filmetriks.dev/errors';

export type ProblemType =
  | 'movie-not-found'
  | 'movie-not-eligible'
  | 'person-not-found'
  | 'invalid-recommendation-input'
  | 'tmdb-unavailable'
  | 'validation-failed'
  | 'internal-error';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ path: string; message: string }>;
}

export class ProblemException extends HttpException {
  constructor(
    readonly problemType: ProblemType,
    title: string,
    status: HttpStatus,
    detail: string,
    readonly errors?: Array<{ path: string; message: string }>,
  ) {
    super({ type: `${BASE}/${problemType}`, title, status, detail, errors }, status);
  }
}

export const problems = {
  movieNotFound: (id: number) =>
    new ProblemException(
      'movie-not-found',
      'Movie not found',
      HttpStatus.NOT_FOUND,
      `No movie with TMDB id ${id}.`,
    ),

  movieNotEligible: (id: number, minVotes: number) =>
    new ProblemException(
      'movie-not-eligible',
      'Movie not eligible for a Filmetriks Score',
      HttpStatus.NOT_FOUND,
      `Movie ${id} exists on TMDB but is not eligible for a Filmetriks Score (needs at least ${minVotes} votes and a release date).`,
    ),

  personNotFound: (id: number) =>
    new ProblemException(
      'person-not-found',
      'Person not found',
      HttpStatus.NOT_FOUND,
      `No person with TMDB id ${id}.`,
    ),

  invalidRecommendationInput: (detail: string) =>
    new ProblemException(
      'invalid-recommendation-input',
      'Invalid recommendation input',
      HttpStatus.UNPROCESSABLE_ENTITY,
      detail,
    ),

  tmdbUnavailable: (detail = 'TMDB did not respond after retries.') =>
    new ProblemException(
      'tmdb-unavailable',
      'TMDB unavailable',
      HttpStatus.SERVICE_UNAVAILABLE,
      detail,
    ),

  validationFailed: (errors: Array<{ path: string; message: string }>) =>
    new ProblemException(
      'validation-failed',
      'Validation failed',
      HttpStatus.BAD_REQUEST,
      'One or more request values are invalid.',
      errors,
    ),
};

export { BASE as PROBLEM_TYPE_BASE };
