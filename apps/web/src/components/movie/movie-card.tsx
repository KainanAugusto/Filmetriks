import type { Locale, MovieCard as MovieCardData } from 'shared';

import { Link } from '@/i18n/navigation';
import { formatReleaseYear } from '@/lib/format';
import { cn } from '@/lib/utils';

import { Poster } from './poster';
import { ScoreChip } from './score-chip';

/** Poster, title, year and score — shared by every grid and rail in the app. */
export function MovieCard({
  movie,
  locale,
  className,
  priority,
}: {
  movie: MovieCardData;
  locale: Locale;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link href={`/movies/${movie.id}`} className={cn('group block', className)}>
      <Poster
        path={movie.posterPath}
        title={movie.title}
        id={movie.id}
        priority={priority}
        className="transition-[transform,box-shadow] duration-200 motion-safe:group-hover:-translate-y-0.5 group-hover:ring-tungsten/60 motion-reduce:transition-none"
      />
      <p className="mt-2.5 line-clamp-2 text-sm leading-snug font-medium text-balance">{movie.title}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground tabular">
          {movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : '—'}
        </span>
        <ScoreChip score={movie.filmetriksScore} locale={locale} />
      </div>
    </Link>
  );
}
