import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AnalyticsService } from './analytics/analytics.service';
import { AppModule } from './app.module';
import { ProblemDetailsFilter } from './common/problem-details.filter';
import { ReferenceService } from './reference/reference.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    // Per-request TMDB debug lines are useful locally, noise in production.
    logger:
      process.env.NODE_ENV === 'production'
        ? ['log', 'warn', 'error', 'fatal']
        : ['log', 'warn', 'error', 'fatal', 'debug'],
  });

  app.useGlobalFilters(new ProblemDetailsFilter());

  // No global ValidationPipe on purpose. Validation is Zod, using the schemas
  // in packages/shared — one contract shared with the web app rather than a
  // parallel set of decorated DTOs (docs/04-API-CONTRATO.md, docs/09-CONVENCOES.md).

  // The web app is the only consumer. In development it runs on a different
  // port, so it needs an explicit origin.
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  });

  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log(`API listening on http://localhost:${port}`);

  // Prime only the small reference on a shared host, after HTTP is listening.
  // The thousand-request analytics warmup remains a separate opt-in.
  const warmAnalytics = process.env.TMDB_WARMUP_ENABLED === 'true';
  if (warmAnalytics || process.env.TMDB_REFERENCE_WARMUP_ENABLED === 'true') {
    void app
      .get(ReferenceService)
      .get()
      .catch(() => undefined)
      .finally(() => {
        if (warmAnalytics) void app.get(AnalyticsService).warmGlobalCounts();
      });
  }
}

void bootstrap();
