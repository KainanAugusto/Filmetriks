import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Archivo, Bodoni_Moda, IBM_Plex_Mono } from 'next/font/google';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import type { Locale } from 'shared';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { QueryProvider } from '@/components/query-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { routing } from '@/i18n/routing';
import { localeAlternates, SITE_URL } from '@/lib/metadata';
import { cn } from '@/lib/utils';

import '../globals.css';

// The three voices of docs/design.md: the title card (Didone), the program
// text (Archivo, whose width axis gives the condensed metadata lines), and
// every number (IBM Plex Mono).
const bodoni = Bodoni_Moda({
  subsets: ['latin', 'latin-ext'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-bodoni',
  display: 'swap',
});
const archivo = Archivo({
  subsets: ['latin', 'latin-ext'],
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
});
const plexMono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0f0d0b' },
    { media: '(prefers-color-scheme: light)', color: '#f5f5f2' },
  ],
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t('title'), template: t('titleTemplate') },
    description: t('description'),
    alternates: localeAlternates('/', locale),
    openGraph: { siteName: 'Filmetriks', locale: locale.replace('-', '_'), type: 'website' },
  };
}

/**
 * The root layout — `[locale]` is the first segment under `app/`, so this
 * plays the role `app/layout.tsx` would in a non-i18n project (docs/07-I18N.md).
 * `suppressHydrationWarning` is required by next-themes, which sets the
 * theme class on <html> before React hydrates.
 */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'nav' });

  return (
    <html
      lang={locale}
      className={cn(bodoni.variable, archivo.variable, plexMono.variable)}
      suppressHydrationWarning
    >
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>
          <ThemeProvider>
            <QueryProvider>
              <TooltipProvider>
                <a
                  href="#content"
                  className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
                >
                  {t('skipToContent')}
                </a>
                <SiteHeader />
                <main id="content" className="min-h-[60dvh]">
                  {children}
                </main>
                <SiteFooter />
              </TooltipProvider>
            </QueryProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
