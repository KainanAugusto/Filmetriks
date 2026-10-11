import { XIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { CompareResponse, Locale } from 'shared';

import { PickSearch } from '@/components/discover/pick-search';
import { ErrorNotice } from '@/components/error-notice';
import { Poster } from '@/components/movie/poster';
import { ContributionBar } from '@/components/score/contribution-bar';
import { Link } from '@/i18n/navigation';
import { ApiError, fetchCompare, fetchMovie } from '@/lib/api';
import {
  formatCount,
  formatDate,
  formatDecimal,
  formatPercentile,
  formatReleaseYear,
  formatScore,
  runtimeParts,
} from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';
import { cn } from '@/lib/utils';

type Params = { params: Promise<{ locale: string }> };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Movie = CompareResponse['movies'][number];
type LeaderKey = keyof CompareResponse['leaders'];

const MIN_IDS = 2;
const MAX_IDS = 4;
/** Interstellar, Inception, The Dark Knight — a ready-made comparison for a first visit. */
const EXAMPLE_IDS = [157336, 27205, 155];

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'compare' });
  return pageMetadata({ locale, href: '/compare', title: t('title'), description: t('intro') });
}

function parseIds(raw: string | string[] | undefined): number[] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return [];
  const ids = value.split(',').map((part) => Number(part.trim()));
  return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].slice(0, MAX_IDS);
}

function hrefFor(ids: number[]): string {
  return ids.length > 0 ? `/compare?ids=${ids.join(',')}` : '/compare';
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md. Two to four films, one column each, every
 * metric on the same row. The API aligns the movies and names the leader of
 * each row (`leaders`); the page only lays the table out. The ids live in
 * the URL, so a comparison can be shared.
 */
export default async function ComparePage({ params, searchParams }: Params & { searchParams: SearchParams }) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('compare');
  const tFooter = await getTranslations('footer');
  const ids = parseIds((await searchParams).ids);

  let data: CompareResponse | null = null;
  let failed: 'not-found' | 'unavailable' | null = null;
  if (ids.length >= MIN_IDS) {
    try {
      data = await fetchCompare(ids, locale);
    } catch (error) {
      failed = error instanceof ApiError && error.is('movie-not-found') ? 'not-found' : 'unavailable';
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pt-12 pb-8 sm:px-6 lg:px-10">
      <header className="max-w-3xl">
        <p className="label-caps text-tungsten">{t('eyebrow')}</p>
        <h1 className="font-cartela mt-2 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] text-balance">{t('title')}</h1>
        <p className="mt-4 text-muted-foreground">{t('intro')}</p>
      </header>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="w-full max-w-xl">
          <PickSearch picks={ids} locale={locale} target="compare" />
        </div>
        <p className="label-caps text-muted-foreground">
          <span className="font-mono tabular">{t('selectionCount', { count: ids.length })}</span>
        </p>
        {ids.length > 0 && (
          <Link href="/compare" scroll={false} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {t('clearSelection')}
          </Link>
        )}
      </div>

      {ids.length > 0 && !data && <SelectedFilms ids={ids} locale={locale} />}

      {ids.length < MIN_IDS && (
        <div className="space-y-3 rounded-xl border border-dashed border-border p-6">
          <p className="text-sm text-muted-foreground">{t('needMore', { count: MIN_IDS - ids.length })}</p>
          <Link href={hrefFor(EXAMPLE_IDS)} className="label-caps inline-block text-tungsten underline-offset-4 hover:underline">
            {t('example')} →
          </Link>
        </div>
      )}

      {failed && (
        <ErrorNotice
          title={t('title')}
          body={failed === 'not-found' ? t('notFound') : t('error')}
          retryHref={failed === 'unavailable' ? hrefFor(ids) : undefined}
        />
      )}

      {data && (
        <section aria-label={t('title')} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {tFooter('reference', {
              date: formatDate(data.reference.computedAt, locale),
              count: data.reference.movieCount,
            })}
          </p>
          <ComparisonTable data={data} ids={ids} locale={locale} />
        </section>
      )}
    </div>
  );
}

async function ComparisonTable({ data, ids, locale }: { data: CompareResponse; ids: number[]; locale: Locale }) {
  const t = await getTranslations('compare');
  const tMovie = await getTranslations('movie');
  const lead = (key: LeaderKey, movie: Movie) => data.leaders[key].includes(movie.id);

  const scoreRow = (
    key: LeaderKey,
    label: string,
    value: (movie: Movie) => string | null,
  ): { key: string; label: string; cell: (movie: Movie) => ReactNode } => ({
    key,
    label,
    cell: (movie) => {
      const shown = value(movie);
      if (shown === null) return <span className="text-xs text-muted-foreground">{t('outOfCompetitionCell')}</span>;
      return <Value leader={lead(key, movie)} label={t('highest')}>{shown}</Value>;
    },
  });

  const rows: Array<{ key: string; label: string; cell: (movie: Movie) => ReactNode }> = [
    {
      key: 'split',
      label: t('rows.split'),
      cell: (movie) =>
        movie.contributions ? (
          <ContributionBar
            compact
            locale={locale}
            parts={[
              { key: 'quality', label: t('rows.quality'), value: movie.contributions.quality, series: 1 },
              { key: 'engagement', label: t('rows.engagement'), value: movie.contributions.engagement, series: 2 },
              { key: 'momentum', label: t('rows.momentum'), value: movie.contributions.momentum, series: 3 },
            ]}
          />
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    scoreRow('quality', t('rows.quality'), (m) => (m.score ? formatDecimal(m.score.qualityScore, locale, 2) : null)),
    scoreRow('engagement', t('rows.engagement'), (m) => (m.score ? formatPercentile(m.score.engagementPct, locale) : null)),
    scoreRow('momentum', t('rows.momentum'), (m) => (m.score ? formatPercentile(m.score.momentumPct, locale) : null)),
    {
      key: 'voteAverage',
      label: t('rows.voteAverage'),
      cell: (m) => <Value leader={lead('voteAverage', m)} label={t('highest')}>{formatDecimal(m.voteAverage, locale, 2)}</Value>,
    },
    {
      key: 'voteCount',
      label: t('rows.voteCount'),
      cell: (m) => <Value leader={lead('voteCount', m)} label={t('highest')}>{formatCount(m.voteCount, locale)}</Value>,
    },
    {
      key: 'year',
      label: t('rows.year'),
      cell: (m) => <span className="font-mono tabular">{m.releaseDate ? formatReleaseYear(m.releaseDate, locale) : '—'}</span>,
    },
    {
      key: 'runtime',
      label: t('rows.runtime'),
      cell: (m) => <span className="font-mono tabular">{m.runtime ? tMovie('runtime', runtimeParts(m.runtime)) : '—'}</span>,
    },
    { key: 'directors', label: t('rows.directors'), cell: (m) => m.directors.join(', ') || '—' },
    { key: 'genres', label: t('rows.genres'), cell: (m) => m.genres.join(', ') || '—' },
  ];

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full table-fixed border-collapse text-sm" style={{ minWidth: 176 + data.movies.length * 176 }}>
        <caption className="sr-only">{t('title')}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="sticky left-0 z-10 w-28 bg-card p-3 text-left align-bottom sm:w-44 sm:p-4">
              <span className="label-caps text-muted-foreground">{t('metric')}</span>
            </th>
            {data.movies.map((movie) => (
              <th key={movie.id} scope="col" className="p-3 text-left align-top font-normal sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/movies/${movie.id}`} className="w-14 shrink-0 sm:w-16">
                    <Poster path={movie.posterPath} title={movie.title} id={movie.id} size="w185" sizes="64px" />
                  </Link>
                  <Link
                    href={hrefFor(ids.filter((id) => id !== movie.id))}
                    scroll={false}
                    aria-label={t('remove', { title: movie.title })}
                    className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
                  >
                    <XIcon className="size-4" />
                  </Link>
                </div>
                <Link
                  href={`/movies/${movie.id}`}
                  className="font-cartela mt-3 line-clamp-3 block text-lg leading-tight text-balance hover:text-tungsten sm:text-xl"
                >
                  {movie.title}
                </Link>
                <p className="mt-1 font-mono text-xs text-muted-foreground tabular">
                  {movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : ''}
                </p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border">
            <th scope="row" className="sticky left-0 z-10 bg-card p-3 text-left font-medium sm:p-4">
              {t('rows.score')}
            </th>
            {data.movies.map((movie) => (
              <td key={movie.id} className="p-3 sm:p-4">
                {movie.score ? (
                  <Value leader={lead('filmetriksScore', movie)} label={t('highest')} large>
                    {formatScore(movie.score.filmetriksScore, locale)}
                  </Value>
                ) : (
                  <span className="label-caps text-[0.625rem] text-muted-foreground">{t('outOfCompetitionCell')}</span>
                )}
              </td>
            ))}
          </tr>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-border last:border-0">
              <th scope="row" className="sticky left-0 z-10 bg-card p-3 text-left font-normal text-muted-foreground sm:p-4">
                {row.label}
              </th>
              {data.movies.map((movie) => (
                <td key={movie.id} className="p-3 align-middle sm:p-4">
                  {row.cell(movie)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function SelectedFilms({ ids, locale }: { ids: number[]; locale: Locale }) {
  const t = await getTranslations('compare');
  const movies = await Promise.all(ids.map((id) => fetchMovie(id, locale).catch(() => null)));

  return (
    <ul className="flex flex-wrap gap-3">
      {ids.map((id, index) => {
        const movie = movies[index];
        const title = movie?.title ?? t('unavailableFilm', { id });
        return (
          <li key={id} className="flex max-w-sm items-center gap-3 rounded-lg border border-border bg-card p-2">
            <div className="w-9 shrink-0">
              <Poster path={movie?.posterPath ?? null} title={title} size="w185" sizes="36px" />
            </div>
            <span className="line-clamp-2 text-sm">{title}</span>
            <Link
              href={hrefFor(ids.filter((chosen) => chosen !== id))}
              scroll={false}
              aria-label={t('remove', { title })}
              className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <XIcon aria-hidden className="size-4" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A metric value; the row's leader carries a tungsten mark plus its name for screen readers — never color alone. */
function Value({ children, leader, label, large = false }: { children: ReactNode; leader: boolean; label: string; large?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-mono tabular', large ? 'text-2xl sm:text-3xl' : 'text-sm sm:text-base', leader && 'text-tungsten')}>
      {children}
      {leader && (
        <span title={label} className="inline-flex items-center">
          <span aria-hidden className="size-1.5 rounded-full bg-tungsten" />
          <span className="sr-only">{label}</span>
        </span>
      )}
    </span>
  );
}
