import type { Metadata } from 'next';
import type { Locale } from 'shared';

import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/** Absolute origin for canonical URLs and Open Graph images. */
export const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
/** Absolute links avoid metadataBase composing a hosting prefix twice. */
export function absoluteSiteUrl(href: string): string {
  return `${SITE_URL}${href === '/' ? '/' : href}`;
}

/**
 * Canonical + hreflang alternates for one route, in every locale
 * (docs/07-I18N.md, "SEO") — the paths come from next-intl, so the
 * `as-needed` prefix rule is applied the same way the links are.
 */
export function localeAlternates(href: string, locale: Locale): Metadata['alternates'] {
  const languages = Object.fromEntries(
    routing.locales.map((l) => [l, absoluteSiteUrl(getPathname({ href, locale: l }))]),
  );
  return {
    canonical: absoluteSiteUrl(getPathname({ href, locale })),
    languages: { ...languages, 'x-default': absoluteSiteUrl(getPathname({ href, locale: routing.defaultLocale })) },
  };
}

export function pageMetadata(options: {
  locale: Locale;
  href: string;
  title: string;
  description: string;
  image?: string | null;
}): Metadata {
  const { locale, href, title, description, image } = options;
  return {
    title,
    description,
    alternates: localeAlternates(href, locale),
    openGraph: {
      title,
      description,
      locale: locale.replace('-', '_'),
      type: 'website',
      images: [{ url: image ?? absoluteSiteUrl('/opengraph-image') }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image ?? absoluteSiteUrl('/opengraph-image')] },
  };
}
