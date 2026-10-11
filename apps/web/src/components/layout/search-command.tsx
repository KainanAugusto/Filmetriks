'use client';

import { useQuery } from '@tanstack/react-query';
import { FilmIcon, SearchIcon, UserIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import type { Locale } from 'shared';

import { Button } from '@/components/ui/button';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useRouter } from '@/i18n/navigation';
import { searchMoviesClient, searchPeopleClient } from '@/lib/api-client';
import { formatReleaseYear, formatScore } from '@/lib/format';
import { posterUrl, profileUrl } from '@/lib/tmdb-image';

/** Any button elsewhere can open the header search by dispatching this event. */
export const OPEN_SEARCH_EVENT = 'filmetriks:open-search';

const MOVIES_SHOWN = 6;
const PEOPLE_SHOWN = 4;

/**
 * The header search — ⌘K / Ctrl+K or "/" from anywhere. Movies and people
 * come from our API (TMDB search behind it, scored on the server); the
 * browser only lists what arrives.
 */
export function SearchCommand() {
  const t = useTranslations('search');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query.trim(), 300);
  const enabled = open && debounced.length >= 2;

  const movies = useQuery({
    queryKey: ['search-movies', debounced, locale],
    queryFn: ({ signal }) => searchMoviesClient(debounced, locale, signal),
    enabled,
    staleTime: 5 * 60_000,
  });
  const people = useQuery({
    queryKey: ['search-people', debounced, locale],
    queryFn: ({ signal }) => searchPeopleClient(debounced, locale, signal),
    enabled,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if ((event.key === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    function onOpenRequest() {
      setOpen(true);
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpenRequest);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpenRequest);
    };
  }, []);

  function go(href: string) {
    setOpen(false);
    setQuery('');
    router.push(href);
  }

  const current = query.trim() === debounced && query.trim().length >= 2;
  const movieResults = current ? movies.data?.results.slice(0, MOVIES_SHOWN) ?? [] : [];
  const peopleResults = current ? people.data?.results.slice(0, PEOPLE_SHOWN) ?? [] : [];
  const offline = enabled && (movies.isPaused || people.isPaused);
  const loading = query.trim().length >= 2 && (!current || movies.isFetching || people.isFetching);
  const failed = current && (movies.isError || people.isError);
  const nothing = current && !loading && !failed && !offline && movies.isSuccess && people.isSuccess && movieResults.length === 0 && peopleResults.length === 0;

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-8 gap-2 px-2.5 text-muted-foreground md:w-56 md:justify-start"
        aria-label={t('open')}
      >
        <SearchIcon aria-hidden />
        <span className="hidden md:inline">{tNav('searchShort')}</span>
        <Kbd className="ml-auto hidden md:inline-flex">⌘K</Kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('title')}
        description={t('placeholder')}
        className="sm:max-w-lg"
      >
        <Command shouldFilter={false} className="rounded-none!">
          <CommandInput value={query} onValueChange={setQuery} placeholder={t('placeholder')} />
          <CommandList className="max-h-[min(28rem,60dvh)]">
            {query.trim().length < 2 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('hint')}</p>
            )}
            {loading && !offline && movieResults.length === 0 && peopleResults.length === 0 && (
              <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">{tCommon('loading')}</p>
            )}
            {offline && <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">{tCommon('offline')}</p>}
            {failed && !offline && (
              <div className="flex items-center justify-between gap-3 px-3 py-4 text-sm">
                <p role="status" className="text-muted-foreground">{t('error')}</p>
                <Button variant="outline" size="sm" onClick={() => { void movies.refetch(); void people.refetch(); }}>
                  {tCommon('retry')}
                </Button>
              </div>
            )}
            {nothing && <CommandEmpty>{t('empty', { query: debounced })}</CommandEmpty>}

            {movieResults.length > 0 && (
              <CommandGroup heading={t('movies')}>
                {movieResults.map((movie) => (
                  <CommandItem
                    key={`m-${movie.id}`}
                    value={`movie-${movie.id}`}
                    onSelect={() => go(`/movies/${movie.id}`)}
                    className="gap-3 py-2"
                  >
                    <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-sm bg-muted">
                      {movie.posterPath ? (
                        <Image src={posterUrl(movie.posterPath, 'w185')} alt="" fill sizes="32px" className="object-cover" />
                      ) : (
                        <FilmIcon className="absolute inset-0 m-auto size-4 text-muted-foreground" aria-hidden />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{movie.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {movie.releaseDate ? formatReleaseYear(movie.releaseDate, locale) : tCommon('none')}
                      </p>
                    </div>
                    {movie.filmetriksScore !== null ? (
                      <span className="font-mono text-sm text-tungsten tabular">
                        {formatScore(movie.filmetriksScore, locale)}
                      </span>
                    ) : (
                      <span className="label-caps text-[0.625rem] text-muted-foreground">
                        {tCommon('outOfCompetition')}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {peopleResults.length > 0 && (
              <CommandGroup heading={t('people')}>
                {peopleResults.map((person) => (
                  <CommandItem
                    key={`p-${person.id}`}
                    value={`person-${person.id}`}
                    onSelect={() => go(`/people/${person.id}`)}
                    className="gap-3 py-2"
                  >
                    <div className="relative size-8 shrink-0 overflow-hidden rounded-full bg-muted">
                      {person.profilePath ? (
                        <Image src={profileUrl(person.profilePath)} alt="" fill sizes="32px" className="object-cover" />
                      ) : (
                        <UserIcon className="absolute inset-0 m-auto size-4 text-muted-foreground" aria-hidden />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{person.name}</p>
                      {person.knownFor.length > 0 && (
                        <p className="truncate text-xs text-muted-foreground">
                          {t('knownFor', { titles: person.knownFor.join(', ') })}
                        </p>
                      )}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
