import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { CountriesResponse, Locale } from 'shared';

import { DataTable } from '@/components/charts/data-table';
import { ErrorNotice } from '@/components/error-notice';
import { MapExplorer } from '@/components/map/map-explorer';
import { BUCKET_SWATCH, NO_DATA_SWATCH, WorldMapSvg } from '@/components/map/world-map-svg';
import { SourceLabel } from '@/components/section-heading';
import { fetchCountries } from '@/lib/api';
import { formatCount } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';
import { cn } from '@/lib/utils';

type Params = { params: Promise<{ locale: string }> };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'map' });
  return pageMetadata({ locale, href: '/map', title: t('title'), description: t('subtitle') });
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md. A choropleth of every TMDB film by
 * country of origin: the counts and their color step (`bucket`) come from
 * the API; the geometry was projected at build time. The browser only
 * paints and handles the selection.
 */
export default async function MapPage({ params, searchParams }: Params & { searchParams: SearchParams }) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations('map');
  const tCommon = await getTranslations('common');
  const tAnalytics = await getTranslations('analytics.countries');
  const raw = (await searchParams).country;
  const requested = (Array.isArray(raw) ? raw[0] : raw)?.toUpperCase();
  const initialCode = requested && /^[A-Z]{2}$/.test(requested) ? requested : null;

  let data: CountriesResponse;
  try {
    data = await fetchCountries(locale);
  } catch {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <ErrorNotice title={tCommon('unavailable.title')} body={tCommon('unavailable.body')} retryHref="/map" />
      </div>
    );
  }

  const buckets = Object.fromEntries(data.countries.map((c) => [c.code, c.bucket]));
  const [first, ...rest] = data.scale.thresholds;
  const legend = [
    t('legendStep', { from: formatCount(0, locale), to: formatCount((first ?? 10) - 1, locale) }),
    ...rest.map((to, i) =>
      t('legendStep', { from: formatCount(data.scale.thresholds[i]!, locale), to: formatCount(to - 1, locale) }),
    ),
    t('legendLast', { from: formatCount(data.scale.thresholds.at(-1) ?? 0, locale) }),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pt-12 pb-8 sm:px-6 lg:px-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-3xl">
          <p className="label-caps text-tungsten">{t('eyebrow')}</p>
          <h1 className="font-cartela mt-2 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] text-balance">{t('title')}</h1>
          <p className="mt-4 text-muted-foreground">{t('subtitle')}</p>
        </div>
        <SourceLabel>{tCommon('sourceGlobal')}</SourceLabel>
      </header>

      <MapExplorer countries={data.countries} initialCode={initialCode} locale={locale}>
        <WorldMapSvg buckets={buckets} label={t('mapLabel')} />
      </MapExplorer>

      <figure className="space-y-3">
        <figcaption className="label-caps text-muted-foreground">{t('legend')}</figcaption>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
          {legend.map((label, bucket) => (
            <li key={label} className="flex items-center gap-2">
              <span aria-hidden className={cn('h-3 w-6 rounded-[3px]', BUCKET_SWATCH[bucket])} />
              <span className="font-mono text-muted-foreground tabular">{label}</span>
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span aria-hidden className={cn('h-3 w-6 rounded-[3px] ring-1 ring-border', NO_DATA_SWATCH)} />
            <span className="text-muted-foreground">{t('noData')}</span>
          </li>
        </ul>
        {data.countries.some((c) => c.datedOnly) && (
          <p className="max-w-3xl text-xs text-muted-foreground">* {tAnalytics('datedOnly')}</p>
        )}
      </figure>

      <section aria-labelledby="all-countries">
        <h2 id="all-countries" className="font-cartela text-2xl">
          {t('tableTitle')}
        </h2>
        <DataTable
          columns={[t('colCountry'), t('colFilms')]}
          rows={data.countries.map((c) => [c.name, `${formatCount(c.movieCount, locale)}${c.datedOnly ? '*' : ''}`])}
        />
      </section>
    </div>
  );
}
