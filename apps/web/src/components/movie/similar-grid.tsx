import { useTranslations } from 'next-intl';
import type { Locale, SimilarMovie } from 'shared';

import { Link } from '@/i18n/navigation';
import { formatReleaseYear } from '@/lib/format';

import { Poster } from './poster';
import { ScoreChip } from './score-chip';

const REASONS_SHOWN = 4;

/** Similarity above 99.5% shows a decimal — companion films really do reach 0.9999, and "100%" would misstate it. */
export function formatMatch(similarity: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: similarity >= 0.995 ? 1 : 0,
  }).format(similarity);
}

/**
 * Neighbours with their reasons (docs/02-REGRAS-DE-NEGOCIO.md, Rule 2):
 * the shared features shown are exactly what went into the number.
 */
export function SimilarGrid({ movies, locale }: { movies: SimilarMovie[]; locale: Locale }) {
  const t = useTranslations('movie.similar');

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
      {movies.map((movie) => {
        const reasons = [
          ...movie.sharedFeatures.genres,
          ...(movie.sharedFeatures.director ? [movie.sharedFeatures.director] : []),
          ...movie.sharedFeatures.cast,
          ...movie.sharedFeatures.keywords,
        ].slice(0, REASONS_SHOWN);

        return (
          <li key={movie.id}>
            <Link href={`/movies/${movie.id}`} className="group block">
              <Poster path={movie.posterPath} title={movie.title} id={movie.id} sizes="(min-width: 1024px) 180px, 45vw" />
              <p className="mt-2.5 line-clamp-2 text-sm leading-snug font-medium group-hover:text-tungsten">
                {movie.title}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted-foreground tabular">
                  {movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : '—'}
                </span>
                <ScoreChip score={movie.filmetriksScore} locale={locale} />
              </div>
              <p className="mt-2 font-mono text-xs text-foreground tabular">
                {t('match', { pct: formatMatch(movie.similarity, locale) })}
              </p>
              {reasons.length > 0 && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={reasons.join(' · ')}>
                  {reasons.join(' · ')}
                </p>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
