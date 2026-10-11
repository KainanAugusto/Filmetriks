import type { Locale } from 'shared';

/**
 * Every number and date on screen goes through `Intl`, never a template
 * string or `toFixed()` — the decimal separator alone (`87.8` vs `87,8`)
 * is the case that breaks first (docs/07-I18N.md).
 */

export function formatScore(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

/** Raw values that need more precision than a score — `Q = 8.693`, `C = 6.41`. */
export function formatDecimal(value: number, locale: Locale, digits = 2): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * A percentile rank (0–1) for display. Truncated, never rounded up, above
 * 99%: Interstellar's engagement is 0.99998, and "100%" would claim it beats
 * every film including itself — it reads "99.9%" instead.
 */
export function formatPercentile(value: number, locale: Locale): string {
  if (value < 0.99) return formatPercent(value, locale);
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.floor(value * 1000) / 1000);
}

/** A share with one decimal — for weights that sit near 0% or 100%, where whole percents would round them away. */
export function formatShare(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatCount(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** 12.9K / 1,2 mi — for axis ticks and dense tables only. */
export function formatCompact(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * A percentile rank (0–1) as the whole percentile it falls in: 0.961 → 96.
 * Shown as "p96" next to a curve — the statistical shorthand is the same in
 * both locales, so only the number goes through Intl.
 */
export function percentileNumber(rank: number): number {
  return Math.min(99, Math.max(1, Math.floor(rank * 100)));
}

/** For real timestamps (e.g. `CorpusStats.computedAt`) — the viewer's local time is the correct read of "when did this happen". */
export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date);
}

export function formatDateShort(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/** A timestamp in UTC — `timeZoneName` can't be combined with date/time styles, so the zone is appended. */
export function formatDateTime(date: Date, locale: Locale): string {
  const formatted = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date);
  return `${formatted} UTC`;
}

/**
 * For `releaseDate` and any other date-only value (TMDB's `YYYY-MM-DD`,
 * parsed as midnight UTC) — pinned to UTC. Without this,
 * any viewer (or server) in a timezone behind UTC sees the previous day:
 * `1994-09-23` rendered in America/Sao_Paulo (UTC-3) becomes "22 de
 * setembro" instead of 23. Caught by testing in the browser, not by
 * typecheck — this is a genuinely different formatter from `formatDate`,
 * not a duplicate.
 */
export function formatReleaseDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date);
}

export function formatReleaseDateShort(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function formatReleaseYear(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function runtimeParts(minutes: number): {
  hours: number;
  minutes: number;
} {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** "Brasil" / "Brazil" from `BR` — no Country table exists on purpose (docs/03-MODELO-DE-DADOS.md). */
export function regionName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** "japonês" / "Japanese" from `ja`. */
export function languageName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Two-letter initials for a person without a profile photo (docs/06-PAGINAS-E-UX.md). */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
