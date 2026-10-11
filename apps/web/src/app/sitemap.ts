import type { MetadataRoute } from 'next';

import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { absoluteSiteUrl } from '@/lib/metadata';

const pages = ['/', '/discover', '/compare', '/analytics', '/map', '/method'];

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.flatMap((href) => {
    const languages = Object.fromEntries(
      routing.locales.map((locale) => [locale, absoluteSiteUrl(getPathname({ href, locale }))]),
    );
    return routing.locales.map((locale) => ({
      url: absoluteSiteUrl(getPathname({ href, locale })),
      alternates: { languages },
    }));
  });
}
