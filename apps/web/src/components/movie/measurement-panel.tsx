import { useTranslations } from 'next-intl';
import type { Locale, MovieDetail } from 'shared';

import { PositionRuler } from '@/components/score/position-ruler';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { formatDecimal, formatPercentile, formatScore } from '@/lib/format';

/**
 * "A medição": the score as a mono numeral and its three axes, each as a
 * position on a rule — Audience rating on 0–10 with the mean C marked,
 * Engagement and Momentum on 0–100%. Never labelled as critics
 * (docs/adr/0004-sem-nota-de-critica.md).
 */
export function MeasurementPanel({
  score,
  movieId,
  isProvisional,
  locale,
}: {
  score: NonNullable<MovieDetail['score']>;
  movieId: number;
  isProvisional: boolean;
  locale: Locale;
}) {
  const t = useTranslations('movie');

  const axes = [
    {
      key: 'quality',
      label: t('axis.quality'),
      hint: t('axis.qualityHint'),
      value: `${formatDecimal(score.qualityScore, locale)}`,
      unit: t('measure.outOf10'),
      position: score.qualityScore / 10,
      reference: score.corpusMean / 10,
      series: 1 as const,
    },
    {
      key: 'engagement',
      label: t('axis.engagement'),
      hint: t('axis.engagementHint'),
      value: formatPercentile(score.engagementPct, locale),
      unit: '',
      position: score.engagementPct,
      reference: undefined,
      series: 2 as const,
    },
    {
      key: 'momentum',
      label: t('axis.momentum'),
      hint: t('axis.momentumHint'),
      value: formatPercentile(score.momentumPct, locale),
      unit: '',
      position: score.momentumPct,
      reference: undefined,
      series: 3 as const,
    },
  ];

  return (
    <section aria-labelledby="measure-title" className="rounded-2xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h2 id="measure-title" className="label-caps text-muted-foreground">
            {t('measure.title')} · Filmetriks Score
          </h2>
          <p className="mt-2 font-mono text-7xl leading-none font-medium tracking-tight text-tungsten sm:text-8xl">
            {formatScore(score.filmetriksScore, locale)}
          </p>
        </div>
        <Link href={`/movies/${movieId}/score`} className={buttonVariants({ variant: 'outline' })}>
          {t('measure.breakdown')} →
        </Link>
      </div>

      {isProvisional && (
        <p className="mt-5 inline-flex rounded-md border border-tungsten/40 bg-tungsten/10 px-3 py-1.5 text-sm text-foreground">
          {t('provisional.badge')}
        </p>
      )}

      <dl className="mt-8 space-y-6">
        {axes.map((axis) => (
          <div key={axis.key} className="grid gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr_8rem] sm:items-center">
            <dt>
              <span className="block font-medium">{axis.label}</span>
              <span className="block text-xs text-muted-foreground">{axis.hint}</span>
            </dt>
            <PositionRuler value={axis.position} reference={axis.reference} series={axis.series} />
            <dd className="font-mono text-2xl whitespace-nowrap tabular sm:text-right">
              {axis.value}
              {axis.unit && <span className="ml-1 text-xs text-muted-foreground">{axis.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
