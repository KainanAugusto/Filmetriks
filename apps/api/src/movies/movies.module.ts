import { Module } from '@nestjs/common';

import { TmdbModule } from '../tmdb/tmdb.module';
import { MovieRecordsService } from './movie-records.service';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { SimilarityService } from './similarity.service';

@Module({
  imports: [TmdbModule],
  controllers: [MoviesController],
  providers: [MoviesService, MovieRecordsService, SimilarityService],
  exports: [MovieRecordsService, SimilarityService],
})
export class MoviesModule {}
