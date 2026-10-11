import { useTranslations } from 'next-intl';
import type { Locale, MovieExtras } from 'shared';

import { formatDate, formatDecimal } from '@/lib/format';

/**
 * TMDB user reviews, newest first, as plain-text excerpts with the full
 * text one link away. When the locale has none, the English ones are shown
 * under an explicit label (docs/07-I18N.md) — never passed off as Portuguese.
 */
export function Reviews({ reviews, locale }: { reviews: MovieExtras['reviews']; locale: Locale }) {
  const t = useTranslations('movie.reviews');
  if (reviews.items.length === 0) return null;
  const foreign = reviews.locale !== locale;

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {t('count', { count: reviews.totalResults })}
        {foreign && <span className="ml-2 text-foreground">· {t('englishOnly')}</span>}
      </p>
      <ul className="mt-6 grid gap-5 md:grid-cols-2">
        {reviews.items.map((review) => (
          <li key={review.id} className="flex flex-col rounded-xl border border-border bg-card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{review.author}</p>
              {review.rating !== null && (
                <p className="font-mono text-sm text-tungsten tabular">
                  {t('rating', { rating: formatDecimal(review.rating, locale, review.rating % 1 === 0 ? 0 : 1) })}
                </p>
              )}
            </div>
            <p className="font-mono text-xs text-muted-foreground">{formatDate(review.createdAt, locale)}</p>
            <p
              lang={foreign ? 'en' : undefined}
              className="mt-3 line-clamp-6 text-sm leading-relaxed whitespace-pre-line text-muted-foreground"
            >
              {review.excerpt}
            </p>
            {review.url && (
              <a
                href={review.url}
                target="_blank"
                rel="noreferrer"
                className="mt-auto pt-4 text-xs underline decoration-tungsten underline-offset-4"
              >
                {t('readMore')}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
