import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { locale as rootLocale } from 'next/root-params';

import { routing } from './routing';

/**
 * `next/root-params` is brand new (Next 16.3.0 — CLAUDE.md tracks these
 * traps). Verified empirically, not assumed: with only the destructured
 * `locale` from `getRequestConfig`, every page rendered with the correct
 * URL prefix and `<html lang>` but next-intl kept resolving to en-US
 * messages regardless — the callback's `locale` was arriving empty in this
 * exact Next 16 + next-intl 4 combination. `[locale]` is the root segment,
 * so `next/root-params` exports a matching `locale()` getter that reads it
 * directly instead.
 */
export default getRequestConfig(async ({ locale }) => {
  const resolvedLocale = locale ?? (await rootLocale());

  if (!hasLocale(routing.locales, resolvedLocale)) {
    notFound();
  }

  return {
    locale: resolvedLocale,
    messages: (await import(`../../messages/${resolvedLocale}.json`)).default,
  };
});
