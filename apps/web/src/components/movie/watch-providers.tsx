'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useState } from 'react';
import type { Locale, MovieExtras, WatchProvider } from 'shared';

import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchMovieExtrasClient } from '@/lib/api-client';
import { logoUrl } from '@/lib/tmdb-image';

const KINDS = ['flatrate', 'free', 'ads', 'rent', 'buy'] as const;

/**
 * "Onde assistir" — JustWatch data relayed by TMDB, for the visitor's
 * region by default and any other region on request (one cached API call
 * per movie serves every region). JustWatch attribution is a condition of
 * using the data and stays visible.
 */
export function WatchProviders({
  movieId,
  locale,
  initial,
}: {
  movieId: number;
  locale: Locale;
  initial: MovieExtras;
}) {
  const t = useTranslations('movie.watch');
  const tCommon = useTranslations('common');
  const defaultRegion = initial.region;
  const [region, setRegion] = useState(defaultRegion);

  const query = useQuery({
    queryKey: ['extras', movieId, locale, region],
    queryFn: ({ signal }) => fetchMovieExtrasClient(movieId, locale, region, signal),
    initialData: region === defaultRegion ? initial : undefined,
    staleTime: 60 * 60_000,
  });

  const regions = initial.availableRegions;
  const regionLabel = regions.find((r) => r.code === region)?.name ?? region;

  const offer = query.data?.watchProviders ?? null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t('attribution')}</p>
        <label className="flex items-center gap-2 text-sm">
          <span className="label-caps text-muted-foreground">{t('region')}</span>
          <Select value={region} onValueChange={(value) => value && setRegion(value)}>
            <SelectTrigger className="w-48" aria-label={t('region')}>
              <SelectValue>{regionLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {regions.map((r) => (
                <SelectItem key={r.code} value={r.code}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>

      <div aria-live="polite" aria-busy={query.isFetching} className={query.isFetching ? 'opacity-60 transition-opacity' : undefined}>
        {query.isPaused ? (
          <p className="mt-5 text-sm text-muted-foreground">{tCommon('offline')}</p>
        ) : query.isError ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm">
            <p className="text-muted-foreground">{t('error')}</p>
            <Button variant="outline" size="sm" onClick={() => query.refetch()}>{tCommon('retry')}</Button>
          </div>
        ) : offer ? (
          <div className="mt-5 space-y-5">
            {KINDS.filter((kind) => offer[kind].length > 0).map((kind) => (
              <ProviderRow key={kind} label={t(kind)} providers={offer[kind]} />
            ))}
            <a
              href={offer.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm underline decoration-tungsten underline-offset-4"
            >
              {t('allOptions')}
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>
          </div>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">
            {query.isFetching ? t('loading') : t('none', { region: regionLabel })}
          </p>
        )}
      </div>
    </div>
  );
}

function ProviderRow({ label, providers }: { label: string; providers: WatchProvider[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[7rem_1fr] sm:items-center">
      <p className="label-caps text-muted-foreground">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {providers.map((provider) => (
          <li
            key={provider.id}
            className="flex items-center gap-2 rounded-lg border border-border bg-background py-1 pr-3 pl-1"
            title={provider.name}
          >
            {provider.logoPath ? (
              <Image
                src={logoUrl(provider.logoPath)}
                alt=""
                width={28}
                height={28}
                className="size-7 rounded-md"
              />
            ) : (
              <span className="size-7 rounded-md bg-muted" aria-hidden />
            )}
            <span className="text-sm">{provider.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
