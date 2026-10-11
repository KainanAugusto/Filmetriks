import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from 'shared';

import { ReferenceService } from '../reference/reference.service';
import { TmdbClientService } from '../tmdb/tmdb-client.service';

/**
 * GET /health — spec: docs/04-API-CONTRATO.md.
 *
 * There is no database (docs/adr/0008-somente-api-sem-banco.md): what can
 * be down is TMDB, and what can be stale is the score's daily reference.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly reference: ReferenceService,
  ) {}

  @Get()
  async check(): Promise<HealthResponse> {
    const tmdbUp = await this.tmdb
      .getGenres('en-US')
      .then(() => true)
      .catch(() => false);
    const ref = this.reference.peek();

    return {
      status: tmdbUp ? 'ok' : 'degraded',
      tmdb: tmdbUp ? 'up' : 'down',
      reference: ref ? { computedAt: ref.computedAt, movieCount: ref.movieCount } : null,
    };
  }
}
