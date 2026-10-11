import { getLocale, getTranslations } from 'next-intl/server';
import type { Locale } from 'shared';

import { Link } from '@/i18n/navigation';
import { fetchHealth } from '@/lib/api';
import { formatDate } from '@/lib/format';

import { NAV_ITEMS } from './nav-items';

/**
 * TMDB's attribution is a condition of using its API, verbatim and in
 * English in both locales (docs/05-SINCRONIZACAO-TMDB.md, CLAUDE.md rule 7)
 * — it is not app copy, so it doesn't go through next-intl.
 */
export async function SiteFooter() {
  const t = await getTranslations('footer');
  const tNav = await getTranslations('nav');
  const locale = (await getLocale()) as Locale;
  const health = await fetchHealth().catch(() => null);
  const reference = health?.reference ?? null;

  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-10">
        <div className="space-y-3">
          <p className="font-cartela text-3xl italic">Filmetriks</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t('tagline')}</p>
          {reference && (
            <p className="font-mono text-xs text-muted-foreground tabular">
              {t('reference', {
                date: formatDate(reference.computedAt, locale),
                count: reference.movieCount,
              })}
            </p>
          )}
        </div>

        <nav aria-label={tNav('primary')}>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/" className="text-muted-foreground hover:text-foreground">
                {tNav('home')}
              </Link>
            </li>
            {NAV_ITEMS.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="text-muted-foreground hover:text-foreground">
                  {tNav(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-3 text-sm">
          <p className="label-caps text-muted-foreground">{t('data')}</p>
          <p className="text-muted-foreground" lang="en">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
          <a
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noreferrer"
            className="inline-block text-foreground underline decoration-tungsten underline-offset-4"
          >
            The Movie Database
          </a>
          <p className="text-xs">
            <Link href="/method" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {t('method')}
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
