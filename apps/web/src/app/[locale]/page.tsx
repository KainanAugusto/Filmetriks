import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import type { AnalyticsOverview, Locale } from 'shared';

import { DataTable } from '@/components/charts/data-table';
import { RatingDistribution } from '@/components/charts/rating-distribution';
import { ErrorNotice } from '@/components/error-notice';
import { OpenSearchButton } from '@/components/layout/open-search-button';
import { MovieRail } from '@/components/movie/movie-rail';
import { RankedList } from '@/components/movie/ranked-list';
import { SectionHeading, SourceLabel } from '@/components/section-heading';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { fetchAnalyticsOverview, fetchNowPlaying } from '@/lib/api';
import {
  formatCount,
  formatDate,
  formatDecimal,
  formatPercent,
  formatReleaseDateShort,
  regionName,
} from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({ locale, href: '/', title: t('title'), description: t('description') });
}

/**
 * Home (docs/06-PAGINAS-E-UX.md): make it clear in five seconds this is
 * measurement, not a catalogue. Each section loads on its own, so a slow
 * TMDB list never blanks the page.
 */
export default async function HomePage({ params }: Params) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  // Rendered per request (data still comes from the fetch cache): prerendering at
  // build time would bake in an error state wherever the API isn't up yet (Docker build).
  await connection();
  const overview = await fetchAnalyticsOverview(locale).catch(() => null);

  return (
    <>
      <Hero overview={overview} locale={locale} />
      <div className="mx-auto max-w-7xl space-y-24 px-4 sm:px-6 lg:px-10">
        <Suspense fallback={<RailSkeleton />}>
          <NowPlaying locale={locale} />
        </Suspense>
        {overview ? (
          <>
            <Programs overview={overview} locale={locale} />
            <Genres overview={overview} locale={locale} />
            <MethodTeaser overview={overview} locale={locale} />
          </>
        ) : (
          <HomeError />
        )}
      </div>
    </>
  );
}

async function Hero({ overview, locale }: { overview: AnalyticsOverview | null; locale: Locale }) {
  const t = await getTranslations('home');
  const ref = overview?.reference;

  return (
    <section className="relative overflow-hidden border-b border-border">
      <div className="mx-auto max-w-7xl px-4 pt-14 pb-10 sm:px-6 sm:pt-20 lg:px-10">
        {ref && (
          <p className="label-caps text-tungsten">
            {t('eyebrow', { date: formatDate(ref.computedAt, locale), count: ref.movieCount })}
          </p>
        )}
        <h1 className="font-cartela mt-5 text-[clamp(3.5rem,11vw,9rem)] leading-[0.86] tracking-[-0.03em]">
          {t('title')}
          <br />
          <em className="text-tungsten">{t('titleAccent')}</em>
        </h1>
        <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:items-end">
          <p className="max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">{t('lede')}</p>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <OpenSearchButton>{t('searchCta')}</OpenSearchButton>
            <Link href="/method" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              {t('methodCta')}
            </Link>
          </div>
        </div>

        {ref && overview && (
          <figure className="mt-14">
            <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
              <span className="label-caps text-muted-foreground">
                {t('curve.title', { count: formatCount(ref.movieCount, locale) })}
              </span>
              <SourceLabel>{formatCount(ref.movieCount, locale)} · TMDB</SourceLabel>
            </figcaption>
            <RatingDistribution
              bins={overview.ratingHistogram}
              mean={ref.meanVoteAverage}
              marks={overview.selection.movies.map((m) => ({ id: m.id, title: m.title, value: m.voteAverage }))}
              locale={locale}
              meanLabel={t('curve.marker', { mean: formatDecimal(ref.meanVoteAverage, locale) })}
              axisLabel={t('curve.title', { count: formatCount(ref.movieCount, locale) })}
            />
            <p className="mt-3 max-w-3xl text-sm text-muted-foreground">
              {t('curve.caption', { mean: formatDecimal(ref.meanVoteAverage, locale) })}
            </p>
            <DataTable
              columns={[t('curve.tableBin'), t('curve.tableCount')]}
              rows={overview.ratingHistogram.map((bin) => [
                `${formatDecimal(bin.from, locale, 2)} – ${formatDecimal(bin.to, locale, 2)}`,
                formatCount(bin.count, locale),
              ])}
            />
          </figure>
        )}
      </div>
    </section>
  );
}

async function NowPlaying({ locale }: { locale: Locale }) {
  const t = await getTranslations('home');
  const data = await fetchNowPlaying(locale).catch(() => null);
  if (!data) return null;

  return (
    <section className="pt-16">
      <SectionHeading
        eyebrow={regionName(data.region, locale)}
        title={t('nowPlaying.title')}
        description={t('nowPlaying.subtitle', {
          region: regionName(data.region, locale),
          from: formatReleaseDateShort(data.dates.minimum, locale),
          to: formatReleaseDateShort(data.dates.maximum, locale),
        })}
      />
      <div className="mt-8">
        {data.results.length > 0 ? (
          <MovieRail movies={data.results} locale={locale} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('nowPlaying.empty')}</p>
        )}
      </div>
    </section>
  );
}

async function Programs({ overview, locale }: { overview: AnalyticsOverview; locale: Locale }) {
  const t = await getTranslations('home');
  return (
    <section className="grid gap-14 lg:grid-cols-2 lg:gap-12">
      <div>
        <SectionHeading
          title={t('selection.title')}
          description={t('selection.subtitle', { pool: overview.selection.poolSize })}
        />
        <div className="mt-6">
          <RankedList movies={overview.selection.movies} locale={locale} />
        </div>
      </div>
      <div>
        <SectionHeading title={t('trending.title')} description={t('trending.subtitle')} />
        <div className="mt-6">
          <RankedList movies={overview.trending.slice(0, 10)} locale={locale} />
        </div>
      </div>
    </section>
  );
}

async function Genres({ overview, locale }: { overview: AnalyticsOverview; locale: Locale }) {
  const t = await getTranslations('home');
  if (overview.topGenres.length === 0) return null;

  return (
    <section>
      <SectionHeading
        title={t('genres.title')}
        description={t('genres.subtitle')}
        action={
          <Link href="/analytics" className="text-sm underline decoration-tungsten underline-offset-4">
            {t('genres.more')}
          </Link>
        }
      />
      <ul className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-5">
        {overview.topGenres.map((genre) => (
          <li key={genre.id} className="bg-card p-5">
            <p className="font-cartela text-2xl">{genre.name}</p>
            <p className="mt-3 font-mono text-2xl tabular">{formatCount(genre.movieCount, locale)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('genres.share', { share: formatPercent(genre.wellRatedShare, locale) })}
            </p>
            <div className="mt-3 h-px overflow-hidden bg-muted" aria-hidden>
              <div className="h-full bg-series-1" style={{ width: `${genre.wellRatedShare * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function MethodTeaser({ overview, locale }: { overview: AnalyticsOverview; locale: Locale }) {
  const t = await getTranslations('home');
  const example = overview.selection.movies[0];

  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-8 rounded-2xl border border-border bg-card p-6 sm:p-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div className="max-w-2xl">
        <h2 className="font-cartela text-4xl leading-tight sm:text-5xl">{t('method.title')}</h2>
        <p className="mt-4 text-muted-foreground">
          {t('method.body', { count: formatCount(overview.reference.movieCount, locale) })}
        </p>
      </div>
      {example && (
        <Link
          href={`/movies/${example.id}/score`}
          className={buttonVariants({ size: 'lg', className: 'h-auto py-3 whitespace-normal text-left' })}
        >
          {t('method.cta', { title: example.title })}
        </Link>
      )}
    </section>
  );
}

async function HomeError() {
  const t = await getTranslations('home');
  return <ErrorNotice title={t('errorTitle')} body={t('errorBody')} retryHref="/" />;
}

function RailSkeleton() {
  return (
    <div className="flex gap-4 overflow-hidden pt-16">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="aspect-2/3 w-40 shrink-0 rounded-md" />
      ))}
    </div>
  );
}
