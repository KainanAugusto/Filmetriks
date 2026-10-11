'use client';

import { useQuery } from '@tanstack/react-query';
import { LoaderIcon, PlusIcon, SearchIcon } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import { RECOMMEND_MAX_PICKS, type Locale } from 'shared';

import { Poster } from '@/components/movie/poster';
import { ScoreChip } from '@/components/movie/score-chip';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useRouter } from '@/i18n/navigation';
import { searchMoviesClient } from '@/lib/api-client';
import { formatReleaseYear } from '@/lib/format';

const RESULTS_SHOWN = 8;

const TARGETS = {
  discover: { pathname: '/discover', param: 'picks', max: RECOMMEND_MAX_PICKS, requireEligible: true },
  compare: { pathname: '/compare', param: 'ids', max: 4, requireEligible: false },
} as const;

/**
 * Search-as-you-type through our API (never TMDB directly). Adding a film
 * only rewrites the page's id list in the URL (`?picks=` on /discover,
 * `?ids=` on /compare) — the server page renders everything from there.
 */
export function PickSearch({
  picks,
  locale,
  target = 'discover',
}: {
  picks: number[];
  locale: Locale;
  target?: keyof typeof TARGETS;
}) {
  const { pathname, param, max, requireEligible } = TARGETS[target];
  const t = useTranslations(target);
  const tDiscover = useTranslations('discover');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = useReducedMotion();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState('');
  const [dismissed, setDismissed] = useState(false);
  const debounced = useDebouncedValue(q.trim(), 250);
  const full = picks.length >= max;

  const search = useQuery({
    queryKey: ['pick-search', debounced, locale],
    queryFn: ({ signal }) => searchMoviesClient(debounced, locale, signal),
    enabled: !full && !pending && !dismissed && debounced.length >= 2,
    staleTime: 5 * 60 * 1000,
  });

  function add(id: number) {
    if (pending || full || picks.includes(id)) return;
    setQ('');
    startTransition(() =>
      router.push({ pathname, query: { [param]: [...picks, id].join(',') } }, { scroll: false }),
    );
  }

  const current = q.trim() === debounced;
  const results = current ? search.data?.results.slice(0, RESULTS_SHOWN) ?? [] : [];
  const showList = !full && !pending && !dismissed && q.trim().length >= 2;

  useEffect(() => {
    if (!showList) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setDismissed(true);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [showList]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!showList) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      inputRef.current?.focus();
      setDismissed(true);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('li button:not(:disabled)') ?? []);
    if (buttons.length === 0) return;
    event.preventDefault();
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <InputGroup className="h-12 bg-card">
        <InputGroupAddon>
          {pending || search.isFetching ? <LoaderIcon aria-hidden className="animate-spin" /> : <SearchIcon aria-hidden />}
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); setDismissed(false); }}
          onFocus={() => setDismissed(false)}
          placeholder={full ? t('maxReached') : t('searchPlaceholder')}
          aria-label={t('searchLabel')}
          aria-controls={showList ? listId : undefined}
          disabled={full || pending}
          className="text-base"
        />
      </InputGroup>

      <AnimatePresence>
      {showList && (
        <motion.div
          key="search-results"
          initial={reducedMotion ? false : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.15 }}
          id={listId}
          aria-busy={!current || search.isFetching}
          className="absolute inset-x-0 top-full z-20 mt-2 max-h-[min(28rem,60dvh)] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-xl"
        >
          {search.isPaused ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">{tCommon('offline')}</p>
          ) : current && search.isError ? (
            <div className="flex items-center justify-between gap-3 p-3 text-sm text-muted-foreground">
              {tDiscover('searchError')}
              <Button variant="outline" size="sm" onClick={() => search.refetch()}>
                {tDiscover('searchAgain')}
              </Button>
            </div>
          ) : !current || search.isPending ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">{tCommon('loading')}</p>
          ) : results.length === 0 ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">{tDiscover('searchEmpty')}</p>
          ) : (
            <ul>
              {results.map((movie) => {
                const picked = picks.includes(movie.id);
                const blocked = requireEligible && !movie.eligible;
                return (
                  <li key={movie.id}>
                    <button
                      type="button"
                      onClick={() => add(movie.id)}
                      disabled={picked || blocked || full || pending}
                      aria-label={t('pickAria', { title: movie.title })}
                      className="grid w-full grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg p-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                    >
                      <Poster path={movie.posterPath} title={movie.title} size="w185" sizes="36px" className="rounded-sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{movie.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {movie.releaseDate && <span className="font-mono tabular">{formatReleaseYear(movie.releaseDate, locale)}</span>}
                          {blocked && <> · {tDiscover('notEligibleHint')}</>}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <ScoreChip score={movie.filmetriksScore} locale={locale} />
                        {picked ? (
                          <span className="label-caps text-[0.625rem] text-tungsten">{t('picked')}</span>
                        ) : (
                          !blocked && <PlusIcon aria-hidden className="size-4 text-muted-foreground" />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
