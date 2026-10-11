import { Controller, Get, Header } from '@nestjs/common';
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

  /** Container readiness: the HTTP process can serve requests, without upstream I/O. */
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  check(): HealthResponse {
    const tmdb = this.tmdb.peekStatus();
    const ref = this.reference.peek();

    return {
      status: tmdb === 'up' ? 'ok' : 'degraded',
      tmdb,
      reference: ref ? { computedAt: ref.computedAt, movieCount: ref.movieCount } : null,
    };
  }
}
