import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

import { problems } from './problem-details';

/**
 * Validates and coerces controller input (query, params, body) against a
 * shared Zod schema from `packages/shared` — the same schema the web app
 * types its requests with. Failures become `validation-failed` (RFC 7807),
 * never a bare 400 with Nest's default shape. See docs/04-API-CONTRATO.md.
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw problems.validationFailed(
        result.error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          message: issue.message,
        })),
      );
    }
    return result.data;
  }
}
