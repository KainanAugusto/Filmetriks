import { useTranslations } from 'next-intl';
import type { Locale } from 'shared';

import { formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The score as it appears in lists: the mono numeral in tungsten, or the
 * "out of competition" mark — never a 0 or a dash pretending to be a score.
 */
export function ScoreChip({
  score,
  locale,
  className,
}: {
  score: number | null;
  locale: Locale;
  className?: string;
}) {
  const t = useTranslations('common');
  if (score === null) {
    return (
      <span className={cn('label-caps text-[0.625rem] text-muted-foreground', className)}>
        {t('outOfCompetition')}
      </span>
    );
  }
  return (
    <span
      className={cn('font-mono text-sm font-medium text-tungsten tabular', className)}
      title={t('score')}
    >
      {formatScore(score, locale)}
    </span>
  );
}
