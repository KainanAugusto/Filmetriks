import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { connection } from 'next/server';
import type { AnalyticsOverview, Locale } from 'shared';

import { ErrorNotice } from '@/components/error-notice';
import { RevealOnScroll } from '@/components/reveal-on-scroll';
import { Link } from '@/i18n/navigation';
import { fetchAnalyticsOverview } from '@/lib/api';
import { formatCount, formatDateTime, formatDecimal, formatPercent } from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';

type Params = { params: Promise<{ locale: string }> };

/** The rules in the order a film meets them — eligibility first, recommendations last. */
const RULES = ['eligibility', 'score', 'reference', 'provisional', 'similarity', 'recommendations'] as const;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'method' });
  return pageMetadata({ locale, href: '/method', title: t('title'), description: t('lede') });
}

/**
 * Spec: docs/06-PAGINAS-E-UX.md. The rules of docs/02-REGRAS-DE-NEGOCIO.md
 * in plain words, next to today's live reference — the numbers here are
 * read from the API, never typed into the page.
 */
export default async function MethodPage({ params }: Params) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  // Rendered per request (data still comes from the fetch cache): prerendering at
  // build time would bake in an error state wherever the API isn't up yet (Docker build).
  await connection();
  const t = await getTranslations('method');
  const tCommon = await getTranslations('common');
  const overview: AnalyticsOverview | null = await fetchAnalyticsOverview(locale).catch(() => null);
  const reference = overview?.reference ?? null;
  const example = overview?.selection.movies[0] ?? null;
  const weights = reference?.weights ?? null;

  return (
    <article className="mx-auto max-w-5xl space-y-20 px-4 pt-12 pb-8 sm:px-6 lg:px-10">
      <header className="max-w-3xl">
        <p className="label-caps text-tungsten">{t('eyebrow')}</p>
        <h1 className="font-cartela mt-2 text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.95] text-balance">
          {t('title')}
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t('lede')}</p>
      </header>

      {!reference && (
        <ErrorNotice
          title={tCommon('unavailable.title')}
          body={tCommon('unavailable.body')}
          retryHref="/method"
        />
      )}

      {reference && (
        <section
          aria-labelledby="today"
          className="grid gap-6 rounded-2xl border border-border bg-card p-6 sm:grid-cols-[1fr_auto] sm:p-8"
        >
          <div>
            <h2 id="today" className="label-caps text-tungsten">
              {t('today')}
            </h2>
            <p className="mt-3 max-w-xl text-muted-foreground">
              {t('todayBody', {
                date: formatDateTime(reference.computedAt, locale),
                count: formatCount(reference.movieCount, locale),
                mean: formatDecimal(reference.meanVoteAverage, locale, 2),
              })}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 font-mono tabular sm:gap-10">
            <div>
              <dt className="font-sans text-xs text-muted-foreground">N</dt>
              <dd className="mt-1 text-2xl">{formatCount(reference.movieCount, locale)}</dd>
            </div>
            <div>
              <dt className="font-sans text-xs text-muted-foreground">C</dt>
              <dd className="mt-1 text-2xl">{formatDecimal(reference.meanVoteAverage, locale, 2)}</dd>
            </div>
            <div>
              <dt className="font-sans text-xs text-muted-foreground">m</dt>
              <dd className="mt-1 text-2xl">{formatCount(reference.m, locale)}</dd>
            </div>
          </dl>
        </section>
      )}

      <ol className="space-y-14">
        {RULES.map((rule, index) => (
          <li key={rule}>
            <RevealOnScroll>
              <div className="grid gap-4 sm:grid-cols-[5rem_minmax(0,1fr)]">
                <span aria-hidden className="font-mono text-sm text-tungsten tabular">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="max-w-3xl">
                  <h2 className="font-cartela text-3xl leading-tight sm:text-4xl">
                    {t(`rules.${rule}.title`)}
                  </h2>
                  <p className="mt-3 leading-relaxed text-pretty text-muted-foreground">
                    {rule === 'score'
                      ? !weights
                        ? t('rules.score.bodyWithoutWeights')
                        : t('rules.score.body', {
                            quality: formatPercent(weights.quality, locale),
                            engagement: formatPercent(weights.engagement, locale),
                            momentum: formatPercent(weights.momentum, locale),
                          })
                      : t(`rules.${rule}.body`)}
                  </p>
                  {rule === 'score' && example && (
                    <Link
                      href={`/movies/${example.id}/score`}
                      className="label-caps mt-4 inline-block text-tungsten underline-offset-4 hover:underline"
                    >
                      {t('example', { title: example.title })} →
                    </Link>
                  )}
                </div>
              </div>
            </RevealOnScroll>
          </li>
        ))}
      </ol>

      {weights && (
        <section
          aria-labelledby="formulas"
          className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8"
        >
          <h2 id="formulas" className="font-cartela text-3xl">
            {t('formulas')}
          </h2>
          <div className="space-y-5 overflow-x-auto font-mono text-sm sm:text-base">
            <div>
              <p className="label-caps font-sans text-muted-foreground">{t('formulaScore')}</p>
              <p className="mt-2 whitespace-nowrap">
                FS = 100 × ( {formatDecimal(weights.quality, locale, 2)} × Q/10 +{' '}
                {formatDecimal(weights.engagement, locale, 2)} × E +{' '}
                {formatDecimal(weights.momentum, locale, 2)} × M )
              </p>
            </div>
            <div>
              <p className="label-caps font-sans text-muted-foreground">{t('formulaQuality')}</p>
              <p className="mt-2 whitespace-nowrap">Q = v/(v+m) × R + m/(v+m) × C</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {t('formulaLegend', { m: formatCount(reference!.m, locale) })}
          </p>
        </section>
      )}

      <section aria-labelledby="not-made" className="grid gap-10 sm:grid-cols-2">
        <div>
          <h2 id="not-made" className="font-cartela text-3xl">
            {t('notMade.title')}
          </h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{t('notMade.body')}</p>
        </div>
        <div>
          <h2 className="font-cartela text-3xl">{t('decisions')}</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{t('decisionsBody')}</p>
        </div>
      </section>
    </article>
  );
}
