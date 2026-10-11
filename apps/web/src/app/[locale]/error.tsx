'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';

/**
 * Route error boundary (docs/09-CONVENCOES.md). `retry` re-fetches and
 * re-renders the segment — the right recovery when TMDB timed out — and
 * the message goes through i18n, never the raw error.
 */
export default function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations('common');

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8">
        <h1 className="font-cartela text-3xl sm:text-4xl">{t('unavailable.title')}</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">{t('unavailable.body')}</p>
        <Button className="mt-6" onClick={() => retry()}>
          {t('retry')}
        </Button>
      </div>
    </section>
  );
}
