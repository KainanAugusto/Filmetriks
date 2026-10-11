'use client';

import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CountriesResponse, Locale } from 'shared';

import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatCount } from '@/lib/format';
import { cn } from '@/lib/utils';

import { CountryPanel } from './country-panel';
import { MAP_HEIGHT, MAP_WIDTH } from './world-map-svg';

type Country = CountriesResponse['countries'][number];

const DESKTOP = '(min-width: 1024px)';

/**
 * The interactive layer over the server-rendered map: hover tooltip,
 * selection (outlined with an SVG `<use>` of the country's own path), a
 * searchable country picker for keyboards and small screens, and the detail
 * panel. The selection lives in `?country=`, so a view can be linked.
 */
export function MapExplorer({
  countries,
  initialCode,
  locale,
  children,
}: {
  countries: Country[];
  initialCode: string | null;
  locale: Locale;
  children: ReactNode;
}) {
  const t = useTranslations('map');
  const reducedMotion = useReducedMotion();
  const byCode = new Map(countries.map((c) => [c.code, c]));
  const [selected, setSelected] = useState<string | null>(initialCode);
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // On a phone the map is wider than the screen: bring the selected country into view.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const shape = selected ? document.getElementById(`country-${selected}`) : null;
    if (!scroller || !(shape instanceof SVGGraphicsElement) || scroller.scrollWidth <= scroller.clientWidth) return;
    const box = shape.getBBox();
    const scale = (frameRef.current?.clientWidth ?? MAP_WIDTH) / MAP_WIDTH;
    scroller.scrollTo({ left: (box.x + box.width / 2) * scale - scroller.clientWidth / 2, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, [selected, reducedMotion]);

  function select(code: string | null) {
    setSelected(code);
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('country', code);
    else url.searchParams.delete('country');
    window.history.replaceState(null, '', url);
    if (code && !window.matchMedia(DESKTOP).matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' }));
    }
  }

  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => !event.defaultPrevented && !pickerOpen && event.key === 'Escape' && select(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, pickerOpen]);

  function codeAt(target: EventTarget | null): string | null {
    return target instanceof Element ? (target.closest('[data-code]')?.getAttribute('data-code') ?? null) : null;
  }

  const hovered = hover ? byCode.get(hover.code) : undefined;
  const selectedCountry = selected ? byCode.get(selected) : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                aria-label={`${t('selectLabel')}: ${selectedCountry?.name ?? t('selectPlaceholder')}`}
                className="w-full justify-between font-normal sm:w-72"
              />
            }
          >
            <span className={cn('truncate', !selectedCountry && 'text-muted-foreground')}>
              {selectedCountry?.name ?? t('selectPlaceholder')}
            </span>
            <ChevronsUpDownIcon aria-hidden className="size-4 opacity-60" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-0">
            <Command>
              <CommandInput autoFocus placeholder={t('searchCountry')} />
              <CommandList className="max-h-80">
                <CommandEmpty>{t('noCountry')}</CommandEmpty>
                {countries.map((country) => (
                  <CommandItem
                    key={country.code}
                    value={`${country.name} ${country.code}`}
                    onSelect={() => {
                      select(country.code);
                      setPickerOpen(false);
                    }}
                  >
                    <CheckIcon className={cn('size-4', selected === country.code ? 'opacity-100' : 'opacity-0')} />
                    <span className="flex-1 truncate">{country.name}</span>
                    <span className="font-mono text-xs text-muted-foreground tabular">
                      {formatCount(country.movieCount, locale)}
                    </span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        <div
          ref={scrollerRef}
          className="overflow-x-auto overscroll-x-contain rounded-xl border border-border bg-card p-2 sm:p-4"
        >
          <div
            ref={frameRef}
            className="relative min-w-[40rem]"
            onPointerMove={(event) => {
              const code = codeAt(event.target);
              const box = frameRef.current?.getBoundingClientRect();
              setHover(code && box ? { code, x: event.clientX - box.left, y: event.clientY - box.top } : null);
            }}
            onPointerLeave={() => setHover(null)}
            onClick={(event) => {
              const code = codeAt(event.target);
              if (code) select(code === selected ? null : code);
            }}
          >
            {children}

            {/* Outlines on top of every country, drawn from the country's own path. */}
            <svg
              aria-hidden
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              className="pointer-events-none absolute inset-0 size-full"
            >
              {hover && hover.code !== selected && (
                <use href={`#country-${hover.code}`} fill="none" className="stroke-foreground/60" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              )}
              {selected && (
                <use href={`#country-${selected}`} fill="none" className="stroke-foreground" strokeWidth={2} vectorEffect="non-scaling-stroke" />
              )}
            </svg>

            {hover && (
              <div
                className="pointer-events-none absolute z-10 w-max max-w-56 rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-lg"
                style={{
                  left: hover.x,
                  top: hover.y,
                  transform: `translate(${hover.x > (frameRef.current?.clientWidth ?? 0) * 0.7 ? 'calc(-100% - 12px)' : '12px'}, -110%)`,
                }}
              >
                <p className="font-medium text-popover-foreground">{hovered?.name ?? hover.code}</p>
                <p className="mt-0.5 font-mono text-muted-foreground tabular">
                  {hovered ? t('global.films', { count: hovered.movieCount }) : t('noData')}
                  {hovered?.datedOnly && '*'}
                </p>
              </div>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {t('hint')} <span className="lg:hidden">{t('scrollHint')}</span>
        </p>
      </div>

      <div ref={panelRef} className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
        <CountryPanel code={selected} locale={locale} onClose={() => select(null)} />
      </div>
    </div>
  );
}
