import { useTranslations } from 'next-intl';
import type { Locale } from 'shared';

import { Link } from '@/i18n/navigation';
import { formatCount } from '@/lib/format';

/**
 * The most important state of the movie page (docs/06-PAGINAS-E-UX.md):
 * a film below Rule 4's threshold is shown in full, "out of competition" —
 * the festival's own term for a film screened without competing. A design
 * decision, worded as one, never an error.
 */
export function OutOfCompetition({ voteCount, releaseDate, locale }: { voteCount: number; releaseDate: Date | null; locale: Locale }) {
  const t = useTranslations('movie');
  const tCommon = useTranslations('common');

  return (
    <section className="relative overflow-hidden rounded-2xl border border-dashed border-border bg-card p-6 sm:p-8">
      <p className="label-caps text-tungsten">{tCommon('outOfCompetition')}</p>
      <p className="font-cartela mt-3 text-3xl italic sm:text-4xl">{tCommon('outOfCompetition')}</p>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        {releaseDate ? t('outOfCompetition.body', { count: formatCount(voteCount, locale) }) : t('outOfCompetition.noReleaseDate')}
      </p>
      <Link href="/method" className="mt-4 inline-block text-sm underline decoration-tungsten underline-offset-4">
        {t('outOfCompetition.link')}
      </Link>
    </section>
  );
}
