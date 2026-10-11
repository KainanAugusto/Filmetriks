'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Locale, TimelineEntry } from 'shared';

import { Poster } from '@/components/movie/poster';
import { ScoreChip } from '@/components/movie/score-chip';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Link } from '@/i18n/navigation';
import { formatScore } from '@/lib/format';

type RoleFilter = 'ALL' | TimelineEntry['role'];

const FIRST_PAGE = 30;

/**
 * Every dated credit in the API's order — chronological, as a
 * retrospective reads — grouped by year. The role filter and the "show
 * all" cut are view state only; entries, scores and order are the API's.
 */
export function Filmography({ entries, locale }: { entries: TimelineEntry[]; locale: Locale }) {
  const t = useTranslations('person.filmography');
  const tCommon = useTranslations('common');
  const [role, setRole] = useState<RoleFilter>('ALL');
  const [expanded, setExpanded] = useState(false);

  const bothRoles = entries.some((e) => e.role === 'DIRECTOR') && entries.some((e) => e.role === 'CAST');
  const filtered = role === 'ALL' ? entries : entries.filter((e) => e.role === role);
  const shown = expanded ? filtered : filtered.slice(0, FIRST_PAGE);

  return (
    <div>
      {bothRoles && (
        <ToggleGroup
          aria-label={t('filterLabel')}
          variant="outline"
          size="sm"
          spacing={0}
          value={[role]}
          onValueChange={(value: string[]) => {
            const next = value[0] as RoleFilter | undefined;
            if (next) {
              setRole(next);
              setExpanded(false);
            }
          }}
          className="mb-6"
        >
          <ToggleGroupItem value="ALL">{t('all')}</ToggleGroupItem>
          <ToggleGroupItem value="DIRECTOR">{t('director')}</ToggleGroupItem>
          <ToggleGroupItem value="CAST">{t('actor')}</ToggleGroupItem>
        </ToggleGroup>
      )}

      <ol className="divide-y divide-border border-y border-border">
        {shown.map((entry, index) => {
          const firstOfYear = index === 0 || shown[index - 1]!.year !== entry.year;
          return (
            <li key={`${entry.id}-${entry.role}-${index}`} className="grid grid-cols-[3.25rem_2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3 sm:grid-cols-[4rem_2.75rem_minmax(0,1fr)_11rem_7rem] sm:gap-x-4">
              <span className="font-mono text-sm text-muted-foreground tabular">{firstOfYear ? entry.year : ''}</span>
              <Poster path={entry.posterPath} title={entry.title} size="w185" sizes="44px" className="rounded-sm" />
              <div className="min-w-0">
                <Link href={`/movies/${entry.id}`} className="line-clamp-2 font-medium leading-snug hover:text-tungsten">
                  {entry.title}
                </Link>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {entry.role === 'DIRECTOR'
                    ? t('director')
                    : entry.character
                      ? t('as', { character: entry.character })
                      : t('actor')}
                </p>
              </div>
              <p className="hidden text-right text-xs text-muted-foreground sm:block">
                {entry.voteCount > 0 ? (
                  <>
                    <span className="font-mono text-sm text-foreground tabular">{formatScore(entry.voteAverage, locale)}</span>
                    <span> · {tCommon('votes', { count: entry.voteCount })}</span>
                  </>
                ) : (
                  t('upcoming')
                )}
              </p>
              <ScoreChip score={entry.filmetriksScore} locale={locale} className="justify-self-end text-right" />
            </li>
          );
        })}
      </ol>

      {!expanded && filtered.length > FIRST_PAGE && (
        <Button variant="outline" className="mt-6" onClick={() => setExpanded(true)}>
          {t('showAll', { count: filtered.length - FIRST_PAGE })}
        </Button>
      )}
    </div>
  );
}
