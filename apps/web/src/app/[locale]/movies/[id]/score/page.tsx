import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Locale, MovieDetail, ScoreBreakdown, ScoreComponent } from 'shared';

import { ErrorNotice } from '@/components/error-notice';
import { Poster } from '@/components/movie/poster';
import { RevealOnScroll } from '@/components/reveal-on-scroll';
import { CdfChart } from '@/components/score/cdf-chart';
import { ContributionBar } from '@/components/score/contribution-bar';
import { QualityChart } from '@/components/score/quality-chart';
import { ScrollProgressBar } from '@/components/scroll-progress-bar';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { ApiError, fetchMovie, fetchMovieScore } from '@/lib/api';
import {
  formatCount,
  formatDateTime,
  formatDecimal,
  formatPercent,
  formatPercentile,
  formatScore,
  formatShare,
} from '@/lib/format';
import { pageMetadata } from '@/lib/metadata';

type Params = { params: Promise<{ locale: string; id: string }> };

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return id;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const [movie, t] = await Promise.all([
    fetchMovie(parseId(id), locale).catch(() => null),
    getTranslations({ locale, namespace: 'score' }),
  ]);
  if (!movie) return {};
  return pageMetadata({
    locale,
    href: `/movies/${movie.id}/score`,
    title: `${t('title')} — ${movie.title}`,
    description: t('lede'),
  });
}

/**
 * The centre of the product (docs/06-PAGINAS-E-UX.md): the visitor can
 * redo the sum on paper and land on the same number. Every value is the
 * API's — this page only lays them out, in the order of the formula.
 */
export default async function ScorePage({ params }: Params) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const movieId = parseId(id);
  const t = await getTranslations('score');
  const tCommon = await getTranslations('common');

  let movie: MovieDetail;
  try {
    movie = await fetchMovie(movieId, locale);
  } catch (error) {
    if (error instanceof ApiError && error.is('movie-not-found')) notFound();
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <ErrorNotice title={tCommon('unavailable.title')} body={tCommon('unavailable.body')} retryHref={`/movies/${id}/score`} />
      </div>
    );
  }

  let breakdown: ScoreBreakdown;
  try {
    breakdown = await fetchMovieScore(movieId);
  } catch (error) {
    if (error instanceof ApiError && error.is('movie-not-eligible')) {
      return (
        <section className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
          <p className="label-caps text-tungsten">{tCommon('outOfCompetition')}</p>
          <h1 className="font-cartela mt-4 text-4xl sm:text-5xl">{t('notEligible.title')}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{t('notEligible.body')}</p>
          <Link href={`/movies/${movieId}`} className={buttonVariants({ variant: 'outline', className: 'mt-8' })}>
            ← {t('notEligible.cta')}
          </Link>
        </section>
      );
    }
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
        <ErrorNotice title={tCommon('unavailable.title')} body={tCommon('unavailable.body')} retryHref={`/movies/${id}/score`} />
      </div>
    );
  }

  const byKey = Object.fromEntries(breakdown.components.map((c) => [c.key, c])) as Record<
    'quality' | 'engagement' | 'momentum',
    ScoreComponent
  >;
  const q = byKey.quality;
  const e = byKey.engagement;
  const m = byKey.momentum;
  const v = q.inputs.voteCount ?? 0;
  const mWeight = q.inputs.m ?? breakdown.reference.m;
  const own = q.inputs.ownWeight ?? 0;

  const fmt2 = (n: number) => formatDecimal(n, locale, 2);
  const fmt3 = (n: number) => formatDecimal(n, locale, 3);

  return (
    <article className="pb-8">
      <ScrollProgressBar />

      <header className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_12rem] lg:px-10">
          <div>
            <Link href={`/movies/${movieId}`} className="label-caps text-muted-foreground hover:text-foreground">
              ← {movie.title}
            </Link>
            <p className="label-caps mt-8 text-tungsten">{t('eyebrow')}</p>
            <h1 className="font-cartela mt-3 text-5xl leading-[0.95] sm:text-7xl">
              {t('title')}
              <span className="mt-2 block text-3xl text-muted-foreground italic sm:text-4xl">{movie.title}</span>
            </h1>
            <p className="mt-8 font-mono text-8xl leading-none font-medium tracking-tight text-tungsten sm:text-9xl">
              {formatScore(breakdown.filmetriksScore, locale)}
            </p>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">{t('lede')}</p>
            {breakdown.isProvisional && (
              <p className="mt-4 inline-flex rounded-md border border-tungsten/40 bg-tungsten/10 px-3 py-2 text-sm">
                {t('provisional')}
              </p>
            )}
          </div>
          <div className="hidden lg:block">
            <Poster path={movie.posterPath} title={movie.title} id={movie.id} size="w342" sizes="192px" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-20 px-4 pt-14 sm:px-6 lg:px-10">
        <section aria-labelledby="formula">
          <h2 id="formula" className="label-caps text-muted-foreground">{t('formula')}</h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card p-6 font-mono text-sm leading-loose sm:text-base">
            <p className="whitespace-nowrap">{`FS = 100 × ( ${fmt2(q.weight)} × Q/10 + ${fmt2(e.weight)} × E + ${fmt2(m.weight)} × M )`}</p>
            <p className="whitespace-nowrap text-muted-foreground">
              {`= 100 × ( ${fmt2(q.weight)} × ${fmt3(q.normalized)} + ${fmt2(e.weight)} × ${fmt3(e.normalized)} + ${fmt2(m.weight)} × ${fmt3(m.normalized)} )`}
            </p>
            <p className="whitespace-nowrap">
              {`= ${formatScore(q.contribution, locale)} + ${formatScore(e.contribution, locale)} + ${formatScore(m.contribution, locale)} = `}
              <span className="text-tungsten">{formatScore(breakdown.filmetriksScore, locale)}</span>
            </p>
          </div>
          <div className="mt-6">
            <ContributionBar
              locale={locale}
              parts={[
                { key: 'quality', label: t('quality.name'), value: q.contribution, series: 1 },
                { key: 'engagement', label: t('engagement.name'), value: e.contribution, series: 2 },
                { key: 'momentum', label: t('momentum.name'), value: m.contribution, series: 3 },
              ]}
            />
          </div>
        </section>

        <Chapter n={1} title={t('quality.name')} component={q} locale={locale}>
          <p className="max-w-3xl text-muted-foreground">{t('quality.why')}</p>
          <p className="mt-6 overflow-x-auto font-mono text-sm whitespace-nowrap sm:text-base">
            {`Q = ${formatCount(v, locale)}/(${formatCount(v, locale)}+${mWeight}) × ${fmt2(q.inputs.voteAverage ?? 0)} + ${mWeight}/(${formatCount(v, locale)}+${mWeight}) × ${fmt2(q.inputs.corpusMean ?? 0)} = `}
            <span className="text-tungsten">{fmt3(q.raw)}</span>
          </p>
          <Inputs
            rows={[
              [t('quality.raw'), fmt2(q.inputs.voteAverage ?? 0)],
              [t('quality.votes'), formatCount(v, locale)],
              [t('quality.m'), formatCount(mWeight, locale)],
              [t('quality.mean'), fmt3(q.inputs.corpusMean ?? 0)],
              [t('quality.corrected'), fmt3(q.raw)],
            ]}
          />
          <p className="mt-4 text-sm text-muted-foreground">
            {t('quality.pull', { own: formatShare(own, locale), prior: formatShare(1 - own, locale) })}
          </p>
          <figure className="mt-8">
            <figcaption className="label-caps mb-4 text-muted-foreground">{t('quality.chartTitle')}</figcaption>
            <QualityChart
              curve={breakdown.curves.quality}
              locale={locale}
              labels={{
                title: t('quality.chartTitle'),
                raw: t('quality.markerRaw', { value: fmt2(breakdown.curves.quality.markers.raw) }),
                mean: t('quality.markerMean', { value: fmt2(breakdown.curves.quality.markers.corpusMean) }),
                corrected: t('quality.markerCorrected', { value: fmt2(breakdown.curves.quality.markers.corrected) }),
              }}
            />
          </figure>
        </Chapter>

        <Chapter n={2} title={t('engagement.name')} component={e} locale={locale}>
          <p className="max-w-3xl text-muted-foreground">{t('engagement.why', { votes: formatCount(v, locale) })}</p>
          <Inputs
            rows={[
              [t('quality.votes'), formatCount(v, locale)],
              ['ln(1 + v)', fmt3(e.raw)],
              ['E', t('percentile', { value: formatPercentile(e.normalized, locale) })],
            ]}
          />
          <figure className="mt-8">
            <figcaption className="label-caps mb-4 text-muted-foreground">{t('engagement.chartTitle')}</figcaption>
            <CdfChart
              points={breakdown.curves.engagement.points}
              marker={breakdown.curves.engagement.marker}
              series={2}
              locale={locale}
              labels={{ title: t('engagement.chartTitle'), x: t('engagement.axisX'), y: t('engagement.axisY'), marker: t('marker') }}
            />
          </figure>
        </Chapter>

        <Chapter n={3} title={t('momentum.name')} component={m} locale={locale}>
          <p className="max-w-3xl text-muted-foreground">{t('momentum.why')}</p>
          <Inputs
            rows={[
              ['popularity', fmt3(m.raw)],
              ['M', t('percentile', { value: formatPercentile(m.normalized, locale) })],
            ]}
          />
          <figure className="mt-8">
            <figcaption className="label-caps mb-4 text-muted-foreground">{t('momentum.chartTitle')}</figcaption>
            <CdfChart
              points={breakdown.curves.momentum.points}
              marker={breakdown.curves.momentum.marker}
              series={3}
              locale={locale}
              labels={{ title: t('momentum.chartTitle'), x: t('momentum.axisX'), y: t('momentum.axisY'), marker: t('marker') }}
            />
          </figure>
        </Chapter>

        <RevealOnScroll>
          <section aria-labelledby="sum" className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <p className="label-caps text-tungsten">{t('chapter', { n: '04' })}</p>
            <h2 id="sum" className="font-cartela mt-2 text-4xl">{t('sum.title')}</h2>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <thead>
                  <tr className="label-caps border-b border-border text-left text-muted-foreground">
                    <th className="py-2 font-semibold" />
                    <th className="py-2 text-right font-semibold">{t('weight')}</th>
                    <th className="py-2 text-right font-semibold">×</th>
                    <th className="py-2 text-right font-semibold">{t('contribution')}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {[q, e, m].map((c) => (
                    <tr key={c.key} className="border-b border-border">
                      <td className="py-3 font-sans">{t(`${c.key}.name`)}</td>
                      <td className="py-3 text-right">{fmt2(c.weight)}</td>
                      <td className="py-3 text-right">{fmt3(c.normalized)}</td>
                      <td className="py-3 text-right">{formatScore(c.contribution, locale)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="pt-4 font-medium" colSpan={3}>
                      {t('sum.total')}
                    </td>
                    <td className="pt-4 text-right font-mono text-2xl text-tungsten tabular">
                      {formatScore(breakdown.filmetriksScore, locale)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </RevealOnScroll>

        <section className="grid gap-10 md:grid-cols-2">
          <div>
            <h2 className="font-cartela text-3xl">{t('reference.title')}</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              {t('reference.body')}
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-4 font-mono text-sm tabular">
              <div>
                <dt className="font-sans text-xs text-muted-foreground">{t('reference.movieCount')}</dt>
                <dd className="mt-1 text-lg">{formatCount(breakdown.reference.movieCount, locale)}</dd>
              </div>
              <div>
                <dt className="font-sans text-xs text-muted-foreground">{t('reference.mean')}</dt>
                <dd className="mt-1 text-lg">{fmt3(breakdown.reference.meanVoteAverage)}</dd>
              </div>
              <div>
                <dt className="font-sans text-xs text-muted-foreground">{t('reference.m')}</dt>
                <dd className="mt-1 text-lg">{formatCount(breakdown.reference.m, locale)}</dd>
              </div>
              <div>
                <dt className="font-sans text-xs text-muted-foreground">{t('reference.date')}</dt>
                <dd className="mt-1 text-sm leading-6">{formatDateTime(breakdown.reference.computedAt, locale)}</dd>
              </div>
            </dl>
          </div>
          <div>
            <h2 className="font-cartela text-3xl">{t('leftOut.title')}</h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>— {t('leftOut.critics')}</li>
              <li>— {t('leftOut.recency')}</li>
              <li>— {t('leftOut.genre')}</li>
            </ul>
          </div>
        </section>
      </div>
    </article>
  );
}

async function Chapter({
  n,
  title,
  component,
  locale,
  children,
}: {
  n: number;
  title: string;
  component: ScoreComponent;
  locale: Locale;
  children: ReactNode;
}) {
  const t = await getTranslations('score');
  return (
    <RevealOnScroll>
      <section aria-labelledby={`chapter-${n}`} className="border-t border-border pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-caps text-tungsten">{t('chapter', { n: String(n).padStart(2, '0') })}</p>
            <h2 id={`chapter-${n}`} className="font-cartela mt-2 text-4xl sm:text-5xl">
              {title}
            </h2>
          </div>
          <p className="sm:text-right">
            <span className="label-caps block text-muted-foreground">
              {t('weight')} {formatPercent(component.weight, locale)} · {t('contribution')}
            </span>
            <span className="font-mono text-4xl tabular">{formatScore(component.contribution, locale)}</span>
          </p>
        </div>
        <div className="mt-6">{children}</div>
      </section>
    </RevealOnScroll>
  );
}

function Inputs({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="mt-6 flex flex-wrap gap-px overflow-hidden rounded-xl border border-border bg-border">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-36 flex-1 basis-36 bg-card p-4">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-mono text-lg tabular">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
