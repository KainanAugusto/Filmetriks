import { Module } from '@nestjs/common';

import { TmdbModule } from '../tmdb/tmdb.module';
import { HealthController } from './health.controller';

@Module({
  imports: [TmdbModule],
  controllers: [HealthController],
})
export class HealthModule {}
