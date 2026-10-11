import { XIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { RECOMMEND_MAX_PICKS, RECOMMEND_MIN_PICKS, type Locale, type MovieDetail } from 'shared';

import { PickSearch } from '@/components/discover/pick-search';
import { ErrorNotice } from '@/components/error-notice';
import { Poster } from '@/components/movie/poster';
import { ScoreChip } from '@/components/movie/score-chip';
import { SectionHeading } from '@/components/section-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { ApiError, fetchAnalyticsOverview, fetchMovie, fetchRecommendations } from '@/lib/api';
import { formatPercent, formatReleaseYear } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';
import { cn } from '@/lib/utils';

type Params = { params: Promise<{ locale: string }> };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MIN_PICKS = RECOMMEND_MIN_PICKS;
const MAX_PICKS = RECOMMEND_MAX_PICKS;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'discover' });
  return pageMetadata({ locale, href: '/discover', title: t('title'), description: t('intro') });
}

/** `?picks=1,2,3` → up to five distinct positive ids; anything else is ignored. */
function parsePicks(raw: string | string[] | undefined): number[] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return [];
  const ids = value.split(',').map((part) => Number(part.trim()));
  return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].slice(0, MAX_PICKS);
}

function hrefFor(ids: number[]): string {
  return ids.length > 0 ? `/discover?picks=${ids.join(',')}` : '/discover';
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md ("`/discover` — Recomendações"). The picks
 * live in the URL — nothing is stored in the browser and a selection can
 * be shared. From three picks on, the server asks POST /recommendations
 * and renders the ranked, explained result (Rule 3).
 */
export default async function DiscoverPage({ params, searchParams }: Params & { searchParams: SearchParams }) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('discover');
  const picks = parsePicks((await searchParams).picks);

  const [pickMovies, overview] = await Promise.all([
    Promise.all(picks.map((id) => fetchMovie(id, locale).catch(() => null))),
    picks.length < MAX_PICKS ? fetchAnalyticsOverview(locale).catch(() => null) : Promise.resolve(null),
  ]);
  const remaining = Math.max(0, MIN_PICKS - picks.length);

  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 pt-12 pb-8 sm:px-6 lg:px-10">
      <header className="max-w-3xl">
        <p className="label-caps text-tungsten">{t('eyebrow')}</p>
        <h1 className="font-cartela mt-2 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] text-balance">{t('title')}</h1>
        <p className="mt-4 text-muted-foreground">{t('intro')}</p>
      </header>

      <section aria-labelledby="picks" className="space-y-6">
        <div className="max-w-2xl">
          <PickSearch picks={picks} locale={locale} />
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="picks" className="label-caps text-muted-foreground">
            {t('selectionHeading')} · <span className="font-mono tabular">{t('selectionCount', { count: picks.length })}</span>
          </h2>
          {picks.length > 0 && (
            <Link href="/discover" scroll={false} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t('clearSelection')}
            </Link>
          )}
        </div>

        <ol className="grid max-w-3xl grid-cols-5 gap-2 sm:gap-4">
          {Array.from({ length: MAX_PICKS }, (_, slot) => {
            const id = picks[slot];
            const movie = pickMovies[slot];
            if (id === undefined) {
              return (
                <li
                  key={`empty-${slot}`}
                  className="flex aspect-2/3 items-start rounded-md border border-dashed border-border p-2 font-mono text-xs text-muted-foreground sm:p-3"
                >
                  {String(slot + 1).padStart(2, '0')}
                </li>
              );
            }
            return (
              <li key={id} className="relative">
                <Poster path={movie?.posterPath ?? null} title={movie?.title ?? `#${id}`} id={id} sizes="(min-width: 768px) 150px, 20vw" />
                <Link
                  href={hrefFor(picks.filter((p) => p !== id))}
                  scroll={false}
                  aria-label={t('removeAria', { title: movie?.title ?? String(id) })}
                  className="absolute top-0 right-0 grid size-9 place-items-center rounded-full bg-background/85 text-foreground ring-1 ring-border backdrop-blur hover:bg-background"
                >
                  <XIcon className="size-4" />
                </Link>
                <p className="mt-2 line-clamp-2 text-xs leading-snug font-medium sm:text-sm">{movie?.title ?? `#${id}`}</p>
                {movie && !movie.eligible && <p className="mt-1 text-xs text-destructive">{t('notEligibleHint')}</p>}
              </li>
            );
          })}
        </ol>

        <p className="text-sm text-muted-foreground">
          {remaining > 0 ? t('pickMore', { count: remaining }) : t('shareHint')}
        </p>
      </section>

      {picks.length >= MIN_PICKS && (
        <Suspense key={picks.join(',')} fallback={<ResultsSkeleton label={t('submitting')} />}>
          <Results picks={picks} pickMovies={pickMovies} locale={locale} />
        </Suspense>
      )}

      {overview && overview.selection.movies.length > 0 && (
        <section aria-labelledby="suggestions" className="space-y-6">
          <SectionHeading id="suggestions" title={t('suggestionsHeading')} description={t('suggestionsNote')} />
          <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5 sm:gap-x-4">
            {overview.selection.movies.map((movie) => {
              const picked = picks.includes(movie.id);
              return (
                <li key={movie.id}>
                  <Link
                    href={hrefFor([...picks, movie.id])}
                    scroll={false}
                    aria-label={t('pickAria', { title: movie.title })}
                    aria-disabled={picked}
                    tabIndex={picked ? -1 : undefined}
                    className={cn('group block', picked && 'pointer-events-none opacity-50')}
                  >
                    <Poster path={movie.posterPath} title={movie.title} id={movie.id} sizes="(min-width: 640px) 20vw, 30vw" className="transition group-hover:ring-2 group-hover:ring-tungsten" />
                    <p className="mt-2 line-clamp-2 text-sm leading-snug font-medium group-hover:text-tungsten">{movie.title}</p>
                    <p className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-mono tabular">{movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : ''}</span>
                      {picked ? <span className="label-caps text-[0.625rem] text-tungsten">{t('picked')}</span> : <ScoreChip score={movie.filmetriksScore} locale={locale} />}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function ResultsSkeleton({ label }: { label: string }) {
  return (
    <section className="space-y-6" aria-busy>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="aspect-2/3 w-full rounded-md" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    </section>
  );
}

async function Results({
  picks,
  pickMovies,
  locale,
}: {
  picks: number[];
  pickMovies: Array<MovieDetail | null>;
  locale: Locale;
}) {
  const t = await getTranslations('discover');
  let items;
  try {
    items = await fetchRecommendations(picks, locale);
  } catch (error) {
    const invalid = error instanceof ApiError && error.is('invalid-recommendation-input');
    return <ErrorNotice title={t('resultsHeading')} body={invalid ? t('invalidPicks') : t('submitError')} retryHref={invalid ? undefined : hrefFor(picks)} />;
  }

  const titleOf = new Map(picks.map((id, i) => [id, pickMovies[i]?.title ?? `#${id}`]));

  if (items.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">{t('emptyResults.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('emptyResults.body')}</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="results" className="space-y-6">
      <SectionHeading id="results" title={t('resultsHeading')} description={t('resultsNote')} />
      <ol className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={`/movies/${item.id}`} className="group block">
              <Poster path={item.posterPath} title={item.title} id={item.id} sizes="(min-width: 1024px) 18vw, (min-width: 640px) 30vw, 45vw" />
              <p className="mt-2.5 line-clamp-2 text-sm leading-snug font-medium group-hover:text-tungsten">{item.title}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-muted-foreground tabular">
                  {item.releaseDate ? formatReleaseYear(item.releaseDate, locale) : ''}
                </span>
                <ScoreChip score={item.filmetriksScore} locale={locale} />
              </div>
              <p className="mt-2 font-mono text-xs text-foreground tabular">
                {t('match', { pct: formatPercent(item.matchPercent / 100, locale) })}
              </p>
              {item.reasons.length > 0 && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground" title={item.reasons.join(' · ')}>
                  {item.reasons.join(' · ')}
                </p>
              )}
              <p className="mt-2 line-clamp-2 text-xs">
                <span className="text-muted-foreground">{t('becauseOfLabel')}: </span>
                {item.becauseOf.map((id) => titleOf.get(id) ?? `#${id}`).join(', ')}
              </p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
