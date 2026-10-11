import { useTranslations } from 'next-intl';
import type { Locale, MovieDetail } from 'shared';

import { formatReleaseDate, languageName, regionName, runtimeParts } from '@/lib/format';

/**
 * The festival-catalogue entry: label in condensed caps, value plain.
 * Country and language names are the runtime's (Intl), never a table.
 */
export function FichaTecnica({ movie, locale }: { movie: MovieDetail; locale: Locale }) {
  const t = useTranslations('movie');
  const runtime = movie.runtime ? runtimeParts(movie.runtime) : null;

  const rows = [
    movie.releaseDate && { label: t('ficha.release'), value: formatReleaseDate(movie.releaseDate, locale) },
    runtime && { label: t('ficha.runtime'), value: t('runtime', runtime) },
    { label: t('ficha.language'), value: languageName(movie.originalLanguage, locale) },
    movie.originCountry.length > 0 && {
      label: t('ficha.countries'),
      value: movie.originCountry.map((code) => regionName(code, locale)).join(', '),
    },
    movie.genres.length > 0 && { label: t('ficha.genres'), value: movie.genres.map((g) => g.name).join(', ') },
  ].filter((row): row is { label: string; value: string } => Boolean(row));

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
      {rows.map((row) => (
        <div key={row.label}>
          <dt className="label-caps text-muted-foreground">{row.label}</dt>
          <dd className="mt-1 text-sm first-letter:uppercase">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
