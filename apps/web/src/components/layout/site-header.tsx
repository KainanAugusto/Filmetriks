import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { Link } from '@/i18n/navigation';

import { LocaleSwitch } from './locale-switch';
import { MobileNav } from './mobile-nav';
import { NavLinks } from './nav-links';
import { SearchCommand } from './search-command';
import { ThemeToggle } from './theme-toggle';

/** The program's masthead: wordmark, sections, search, language, theme. */
export async function SiteHeader() {
  const t = await getTranslations('nav');

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="font-cartela text-[1.6rem] leading-none italic tracking-tight text-foreground"
          aria-label={`Filmetriks — ${t('home')}`}
        >
          Filmetriks
        </Link>

        <nav aria-label={t('primary')} className="ml-4 hidden md:block">
          <NavLinks />
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <SearchCommand />
          {/* useSearchParams needs a Suspense boundary to stay out of the static shell. */}
          <Suspense>
            <LocaleSwitch className="hidden sm:flex" />
          </Suspense>
          <ThemeToggle />
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
