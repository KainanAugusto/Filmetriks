'use client';

import { useQuery } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Locale } from 'shared';

import { Poster } from '@/components/movie/poster';
import { ScoreChip } from '@/components/movie/score-chip';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { fetchCountryDetailClient } from '@/lib/api-client';
import { formatCount, formatPercent, formatReleaseYear } from '@/lib/format';

/**
 * The selected country, as two separately labelled blocks — all of TMDB,
 * then the eligible set with its best-scored films (docs/06-PAGINAS-E-UX.md).
 * Everything here arrives computed from GET /analytics/countries/:code.
 */
export function CountryPanel({ code, locale, onClose }: { code: string | null; locale: Locale; onClose: () => void }) {
  const t = useTranslations('map');
  const tCommon = useTranslations('common');
  const tAnalytics = useTranslations('analytics.countries');
  const detail = useQuery({
    queryKey: ['country-detail', code, locale],
    queryFn: ({ signal }) => fetchCountryDetailClient(code!, locale, signal),
    enabled: code !== null,
    staleTime: 10 * 60 * 1000,
  });

  if (!code) {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
        {t('prompt')}
      </div>
    );
  }

  return (
    <section aria-live="polite" aria-busy={detail.isFetching} className="rounded-xl border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border p-5">
        <div className="min-w-0">
          <p className="label-caps text-muted-foreground">{code}</p>
          {detail.data ? (
            <h2 className="font-cartela mt-1 text-3xl leading-tight text-balance">{detail.data.name}</h2>
          ) : (
            <Skeleton className="mt-2 h-8 w-40" />
          )}
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('close')}>
          <XIcon />
        </Button>
      </header>

      {detail.isPaused ? (
        <p className="p-5 text-sm text-muted-foreground">{tCommon('offline')}</p>
      ) : detail.isError ? (
        <div className="space-y-3 p-5 text-sm">
          <p className="text-muted-foreground">{t('loadError')}</p>
          <Button variant="outline" size="sm" onClick={() => detail.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : !detail.data ? (
        <div className="space-y-4 p-5" aria-hidden>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="divide-y divide-border">
          <div className="p-5">
            <p className="label-caps text-muted-foreground">{t('global.title')}</p>
            <p className="mt-2 font-mono text-3xl tabular">
              {formatCount(detail.data.global.movieCount, locale)}
              {detail.data.global.datedOnly && <span className="text-muted-foreground">*</span>}
            </p>
            <p className="text-sm text-muted-foreground">{t('filmsUnit', { count: detail.data.global.movieCount })}</p>
            {detail.data.global.datedOnly && (
              <p className="mt-3 text-xs text-muted-foreground">* {tAnalytics('datedOnly')}</p>
            )}
          </div>

          <div className="p-5">
            <p className="label-caps text-muted-foreground">{t('eligible.title')}</p>
            <p className="mt-2 font-mono text-3xl tabular">{formatCount(detail.data.eligible.movieCount, locale)}</p>
            <p className="text-sm text-muted-foreground">{t('eligibleUnit', { count: detail.data.eligible.movieCount })}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {detail.data.eligible.wellRatedShare === null
                ? t('eligible.smallSample')
                : t('eligible.share', { share: formatPercent(detail.data.eligible.wellRatedShare, locale) })}
            </p>

            <h3 className="label-caps mt-6 text-muted-foreground">{t('eligible.top')}</h3>
            {detail.data.eligible.topRated.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">{t('eligible.noTop')}</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {detail.data.eligible.topRated.map((movie, index) => (
                  <li key={movie.id}>
                    <Link href={`/movies/${movie.id}`} className="group grid grid-cols-[1.5rem_2.25rem_minmax(0,1fr)_auto] items-center gap-3">
                      <span className="font-mono text-xs text-muted-foreground tabular">{String(index + 1).padStart(2, '0')}</span>
                      <Poster path={movie.posterPath} title={movie.title} size="w185" sizes="36px" className="rounded-sm" />
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm leading-snug font-medium group-hover:text-tungsten">{movie.title}</span>
                        {movie.releaseDate && (
                          <span className="font-mono text-xs text-muted-foreground tabular">
                            {formatReleaseYear(movie.releaseDate, locale)}
                          </span>
                        )}
                      </span>
                      <ScoreChip score={movie.filmetriksScore} locale={locale} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
