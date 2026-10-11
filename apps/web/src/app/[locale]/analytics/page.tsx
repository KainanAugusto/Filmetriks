import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import type { Locale } from 'shared';

import { AnalyticsFilters, type AnalyticsFilterValues } from '@/components/analytics/analytics-filters';
import { BarList } from '@/components/charts/bar-list';
import { ColumnChart } from '@/components/charts/column-chart';
import { DataTable } from '@/components/charts/data-table';
import { ErrorNotice } from '@/components/error-notice';
import { SectionHeading, SourceLabel } from '@/components/section-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { fetchAnalyticsGenres, fetchCountries, fetchLanguages, fetchReleasesPerYear } from '@/lib/api';
import { formatCount, formatPercent } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';

type Params = { params: Promise<{ locale: string }> };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MIN_YEAR = 1900;
const TOP_COUNTRIES = 12;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'analytics' });
  return pageMetadata({ locale, href: '/analytics', title: t('title'), description: t('subtitle') });
}

/** Only well-formed filters reach the API; anything else is ignored, never an error page. */
function parseFilters(raw: Awaited<SearchParams>, maxYear: number): AnalyticsFilterValues {
  const one = (key: string) => (Array.isArray(raw[key]) ? raw[key][0] : raw[key]);
  const year = (key: string) => {
    const value = Number(one(key));
    return Number.isInteger(value) && value >= MIN_YEAR && value <= maxYear ? value : undefined;
  };
  let fromYear = year('fromYear');
  let toYear = year('toYear');
  if (fromYear !== undefined && toYear !== undefined && fromYear > toYear) [fromYear, toYear] = [undefined, undefined];
  const language = one('language');
  return { fromYear, toYear, language: language && /^[a-z]{2}$/.test(language) ? language : undefined };
}

function hrefFor(filters: AnalyticsFilterValues): string {
  const query = new URLSearchParams();
  if (filters.fromYear !== undefined) query.set('fromYear', String(filters.fromYear));
  if (filters.toYear !== undefined) query.set('toYear', String(filters.toYear));
  if (filters.language) query.set('language', filters.language);
  const qs = query.toString();
  return qs ? `/analytics?${qs}` : '/analytics';
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md. Two scales that never share a chart —
 * all of TMDB, and the eligible set — each chart labelled with its own.
 * Every number is a live TMDB count shaped by our API; the page only lays
 * it out (docs/adr/0008-somente-api-sem-banco.md).
 */
export default async function AnalyticsPage({ params, searchParams }: Params & { searchParams: SearchParams }) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('analytics');
  const maxYear = new Date().getUTCFullYear();
  const filters = parseFilters(await searchParams, maxYear);
  const languages = await fetchLanguages(locale).catch(() => ({ languages: [] }));
  const retryHref = hrefFor(filters);

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 pt-12 pb-8 sm:px-6 lg:px-10">
      <header className="max-w-3xl">
        <p className="label-caps text-tungsten">{t('eyebrow')}</p>
        <h1 className="font-cartela mt-2 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] text-balance">{t('title')}</h1>
        <p className="mt-4 text-muted-foreground">{t('subtitle')}</p>
      </header>

      <AnalyticsFilters values={filters} languages={languages.languages} minYear={MIN_YEAR} maxYear={maxYear} />

      <Suspense key={`genres:${retryHref}`} fallback={<ChartSkeleton height="h-[34rem]" />}>
        <GenresSection filters={filters} locale={locale} retryHref={retryHref} />
      </Suspense>

      <Suspense key={`years:${filters.fromYear}:${filters.toYear}`} fallback={<ChartSkeleton height="h-96" />}>
        <ReleasesSection filters={filters} locale={locale} retryHref={retryHref} />
      </Suspense>

      <Suspense fallback={<ChartSkeleton height="h-[30rem]" />}>
        <CountriesSection locale={locale} retryHref={retryHref} />
      </Suspense>
    </div>
  );
}

function ChartSkeleton({ height }: { height: string }) {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-9 w-80 max-w-full" />
      <Skeleton className={`${height} w-full rounded-xl`} />
    </div>
  );
}

async function SectionError({ retryHref }: { retryHref: string }) {
  const t = await getTranslations('analytics.loadError');
  return <ErrorNotice title={t('title')} body={t('body')} retryHref={retryHref} />;
}

async function GenresSection({
  filters,
  locale,
  retryHref,
}: {
  filters: AnalyticsFilterValues;
  locale: Locale;
  retryHref: string;
}) {
  const t = await getTranslations('analytics');
  const tCommon = await getTranslations('common');
  const data = await fetchAnalyticsGenres({ ...filters, locale }).catch(() => null);
  if (!data) return <SectionError retryHref={retryHref} />;

  return (
    <section aria-labelledby="genres" className="space-y-6">
      <SectionHeading
        id="genres"
        title={t('genres.title')}
        description={t('genres.subtitle')}
        action={<SourceLabel>{tCommon('sourceEligible')}</SourceLabel>}
      />
      {data.scope.movieCount === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {t('genres.empty')}
        </p>
      ) : (
        <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <p className="mb-5 font-mono text-xs text-muted-foreground tabular">
            {t('genres.scope', { count: data.scope.movieCount })}
          </p>
          <BarList
            ticks={[0, 0.25, 0.5, 0.75, 1].map((v) => formatPercent(v, locale))}
            rows={data.genres.map((genre) => ({
              key: genre.id,
              label: genre.name,
              fraction: genre.wellRatedShare,
              value: genre.wellRatedShare === null ? tCommon('none') : formatPercent(genre.wellRatedShare, locale),
              note:
                genre.wellRatedShare === null ? t('genres.smallSample') : tCommon('films', { count: genre.movieCount }),
              title: t('genres.wellRated', {
                count: formatCount(genre.wellRatedCount, locale),
                total: formatCount(genre.movieCount, locale),
              }),
            }))}
          />
          <DataTable
            columns={[t('genres.colGenre'), t('genres.colFilms'), t('genres.colWellRated'), t('genres.colShare')]}
            rows={data.genres.map((genre) => [
              genre.name,
              formatCount(genre.movieCount, locale),
              formatCount(genre.wellRatedCount, locale),
              genre.wellRatedShare === null ? tCommon('none') : formatPercent(genre.wellRatedShare, locale),
            ])}
            className="mt-6"
          />
        </div>
      )}
    </section>
  );
}

async function ReleasesSection({
  filters,
  locale,
  retryHref,
}: {
  filters: AnalyticsFilterValues;
  locale: Locale;
  retryHref: string;
}) {
  const t = await getTranslations('analytics');
  const tCommon = await getTranslations('common');
  const data = await fetchReleasesPerYear(filters.fromYear, filters.toYear).catch(() => null);
  if (!data) return <SectionError retryHref={retryHref} />;

  const partialYear = data.years.find((y) => y.partial)?.year;
  const step = data.years.length > 30 ? 10 : data.years.length > 12 ? 5 : 1;
  const yearTicks = data.years.filter((y) => y.year % step === 0).map((y) => String(y.year));

  return (
    <section aria-labelledby="years" className="space-y-6">
      <SectionHeading
        id="years"
        title={t('years.title')}
        description={t('years.subtitle')}
        action={<SourceLabel>{tCommon('sourceGlobal')}</SourceLabel>}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <figure className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <ColumnChart
            data={data.years.map((y) => ({ key: String(y.year), label: String(y.year), value: y.movieCount, partial: y.partial }))}
            locale={locale}
            partialLabel={t('years.partialBar')}
            ticks={yearTicks}
          />
          {partialYear !== undefined && (
            <figcaption className="mt-3 text-xs text-muted-foreground">{t('years.partialNote', { year: partialYear })}</figcaption>
          )}
          <DataTable
            columns={[t('years.colYear'), t('years.colFilms')]}
            rows={data.years.map((y) => [
              y.partial ? `${y.year} (${tCommon('partial')})` : String(y.year),
              formatCount(y.movieCount, locale),
            ])}
          />
        </figure>
        <figure className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <figcaption className="label-caps mb-4 text-muted-foreground">{t('decades.title')}</figcaption>
          <ColumnChart
            data={data.decades.map((d) => ({
              key: String(d.decade),
              label: String(d.decade),
              value: d.movieCount,
              partial: d.partial,
            }))}
            locale={locale}
            partialLabel={tCommon('partial')}
            height={248}
          />
          {data.decades.some((d) => d.partial) && (
            <p className="mt-3 text-xs text-muted-foreground">{t('decades.partialNote')}</p>
          )}
          <DataTable
            columns={[t('decades.colDecade'), t('years.colFilms')]}
            rows={data.decades.map((d) => [
              d.partial
                ? `${t('decades.label', { decade: d.decade })} (${tCommon('partial')})`
                : t('decades.label', { decade: d.decade }),
              formatCount(d.movieCount, locale),
            ])}
          />
        </figure>
      </div>
    </section>
  );
}

async function CountriesSection({ locale, retryHref }: { locale: Locale; retryHref: string }) {
  const t = await getTranslations('analytics');
  const tCommon = await getTranslations('common');
  const data = await fetchCountries(locale, TOP_COUNTRIES).catch(() => null);
  if (!data) return <SectionError retryHref={retryHref} />;

  const top = data.countries;
  const max = Math.max(1, top[0]?.movieCount ?? 1);
  const anyDatedOnly = top.some((c) => c.datedOnly);

  return (
    <section aria-labelledby="countries" className="space-y-6">
      <SectionHeading
        id="countries"
        title={t('countries.title')}
        description={t('countries.subtitle')}
        action={<SourceLabel>{tCommon('sourceGlobal')}</SourceLabel>}
      />
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <BarList
          tone="tungsten"
          rows={top.map((country, index) => ({
            key: country.code,
            label: (
              <>
                <span className="mr-2 font-mono text-xs text-muted-foreground tabular">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {country.name}
              </>
            ),
            fraction: country.movieCount / max,
            value: `${formatCount(country.movieCount, locale)}${country.datedOnly ? '*' : ''}`,
          }))}
        />
        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          {anyDatedOnly && <p className="max-w-2xl text-xs text-muted-foreground">* {t('countries.datedOnly')}</p>}
          <Link href="/map" className="label-caps shrink-0 text-tungsten underline-offset-4 hover:underline">
            {t('countries.map')} →
          </Link>
        </div>
        <DataTable
          columns={[t('countries.colCountry'), t('countries.colFilms')]}
          rows={top.map((c) => [c.name, formatCount(c.movieCount, locale)])}
        />
      </div>
    </section>
  );
}
