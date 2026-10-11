'use client';

import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

export type AnalyticsFilterValues = {
  fromYear?: number;
  toYear?: number;
  language?: string;
};

/**
 * One row of filters above the charts (docs/06-PAGINAS-E-UX.md). Applying
 * them only rewrites the URL — the server page reads the search params and
 * asks our API for the new cut; nothing is filtered in the browser.
 */
export function AnalyticsFilters({
  values,
  languages,
  minYear,
  maxYear,
}: {
  values: AnalyticsFilterValues;
  languages: Array<{ code: string; name: string }>;
  minYear: number;
  maxYear: number;
}) {
  const t = useTranslations('analytics.filters');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fromYear, setFromYear] = useState(values.fromYear?.toString() ?? '');
  const [toYear, setToYear] = useState(values.toYear?.toString() ?? '');
  const [language, setLanguage] = useState(values.language ?? '');
  const [open, setOpen] = useState(false);

  const from = fromYear ? Number(fromYear) : undefined;
  const to = toYear ? Number(toYear) : undefined;
  const invalid = from !== undefined && to !== undefined && from > to;
  const selected = languages.find((l) => l.code === language);
  const active = values.fromYear !== undefined || values.toYear !== undefined || values.language !== undefined;

  function apply(event: React.FormEvent) {
    event.preventDefault();
    if (invalid) return;
    const query: Record<string, string> = {};
    if (from !== undefined) query.fromYear = String(from);
    if (to !== undefined) query.toYear = String(to);
    if (language) query.language = language;
    startTransition(() => router.push({ pathname: '/analytics', query }, { scroll: false }));
  }

  return (
    <form
      onSubmit={apply}
      className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-xl border border-border bg-card p-4"
      aria-label={t('title')}
    >
      <fieldset className="flex items-end gap-2">
        <legend className="sr-only">{t('yearRange')}</legend>
        <label className="grid gap-1.5 text-xs text-muted-foreground">
          {t('fromYear')}
          <Input
            type="number"
            inputMode="numeric"
            min={minYear}
            max={maxYear}
            placeholder={String(minYear)}
            value={fromYear}
            onChange={(e) => setFromYear(e.target.value)}
            aria-invalid={invalid || undefined}
            className="w-24 font-mono tabular"
          />
        </label>
        <span aria-hidden className="pb-2 text-muted-foreground">
          –
        </span>
        <label className="grid gap-1.5 text-xs text-muted-foreground">
          {t('toYear')}
          <Input
            type="number"
            inputMode="numeric"
            min={minYear}
            max={maxYear}
            placeholder={String(maxYear)}
            value={toYear}
            onChange={(e) => setToYear(e.target.value)}
            aria-invalid={invalid || undefined}
            className="w-24 font-mono tabular"
          />
        </label>
      </fieldset>

      <div className="grid gap-1.5 text-xs text-muted-foreground">
        <span aria-hidden>{t('language')}</span>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                aria-label={`${t('language')}: ${selected?.name ?? t('anyLanguage')}`}
                className="w-56 justify-between font-normal"
              />
            }
          >
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {selected ? selected.name : t('anyLanguage')}
            </span>
            <ChevronsUpDownIcon aria-hidden className="size-4 opacity-60" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-0">
            <Command>
              <CommandInput autoFocus placeholder={t('languageSearch')} />
              <CommandList className="max-h-72">
                <CommandEmpty>{t('noLanguage')}</CommandEmpty>
                <CommandItem
                  value={t('anyLanguage')}
                  onSelect={() => {
                    setLanguage('');
                    setOpen(false);
                  }}
                >
                  <CheckIcon className={cn('size-4', language ? 'opacity-0' : 'opacity-100')} />
                  {t('anyLanguage')}
                </CommandItem>
                {languages.map((l) => (
                  <CommandItem
                    key={l.code}
                    value={`${l.name} ${l.code}`}
                    onSelect={() => {
                      setLanguage(l.code);
                      setOpen(false);
                    }}
                  >
                    <CheckIcon className={cn('size-4', language === l.code ? 'opacity-100' : 'opacity-0')} />
                    {l.name}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={invalid || pending}>
          {t('apply')}
        </Button>
        {active && (
          <Button variant="ghost" render={<Link href="/analytics" scroll={false} />} nativeButton={false}>
            {t('clear')}
          </Button>
        )}
      </div>

      <p className={cn('basis-full text-xs', invalid ? 'text-destructive' : 'text-muted-foreground')} role={invalid ? 'alert' : undefined}>
        {invalid ? t('invalidRange') : t('scopeGenres')}
      </p>
    </form>
  );
}
