import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { PROBLEM_TYPE_BASE, type ProblemDetails } from './problem-details';

/**
 * Global filter that serializes every error as RFC 7807.
 *
 * Spec: docs/04-API-CONTRATO.md. Nothing in a controller should ever throw a
 * bare Error — but if it does, this is the net that keeps a stack trace out
 * of the response.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const problem = this.toProblem(exception, request.url);

    if (problem.status >= 500) {
      this.logger.error(`${request.method} ${request.url}`, exception);
    }

    response
      .status(problem.status)
      .type('application/problem+json')
      // Route decorators set success cache headers before the handler runs.
      // Never let an upstream outage stay cached after the service recovers.
      .setHeader('Cache-Control', 'no-store')
      .json(problem);
  }

  private toProblem(exception: unknown, instance: string): ProblemDetails {
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const status = exception.getStatus();

      // Already a ProblemDetails payload (thrown via `problems.*`).
      if (typeof body === 'object' && body !== null && 'type' in body) {
        return { ...(body as ProblemDetails), instance };
      }

      // A built-in Nest exception — map it into the same shape.
      const detail =
        typeof body === 'string'
          ? body
          : ((body as { message?: unknown }).message as string) ??
            exception.message;

      return {
        type: `${PROBLEM_TYPE_BASE}/${status === 404 ? 'not-found' : 'request-failed'}`,
        title: exception.name.replace(/Exception$/, ''),
        status,
        detail: Array.isArray(detail) ? detail.join('; ') : String(detail),
        instance,
      };
    }

    return {
      type: `${PROBLEM_TYPE_BASE}/internal-error`,
      title: 'Internal server error',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: 'An unexpected error occurred.',
      instance,
    };
  }
}
