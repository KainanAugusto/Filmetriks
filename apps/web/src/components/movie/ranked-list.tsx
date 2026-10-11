import type { Locale, MovieCard as MovieCardData } from 'shared';

import { Link } from '@/i18n/navigation';
import { formatReleaseYear } from '@/lib/format';

import { Poster } from './poster';
import { ScoreChip } from './score-chip';

/**
 * A numbered program listing — catalogue number, poster thumbnail, title,
 * year, score. The numbers are real positions in a ranking, which is the
 * only reason they're shown.
 */
export function RankedList({ movies, locale }: { movies: MovieCardData[]; locale: Locale }) {
  return (
    <ol className="divide-y divide-border border-y border-border">
      {movies.map((movie, index) => (
        <li key={movie.id}>
          <Link
            href={`/movies/${movie.id}`}
            className="group grid grid-cols-[2.25rem_2.5rem_1fr_auto] items-center gap-3 py-2.5 transition-colors hover:bg-secondary/50 sm:gap-4"
          >
            <span className="text-right font-mono text-sm text-muted-foreground tabular">
              {String(index + 1).padStart(2, '0')}
            </span>
            <Poster path={movie.posterPath} title={movie.title} size="w185" sizes="40px" className="rounded-sm" />
            <span className="min-w-0">
              <span className="block truncate font-medium group-hover:text-tungsten">{movie.title}</span>
              <span className="font-mono text-xs text-muted-foreground tabular">
                {movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : '—'}
              </span>
            </span>
            <ScoreChip score={movie.filmetriksScore} locale={locale} className="pr-1" />
          </Link>
        </li>
      ))}
    </ol>
  );
}
