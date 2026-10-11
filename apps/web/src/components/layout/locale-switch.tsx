'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

import { usePathname, useRouter } from '@/i18n/navigation';
import { routing, type AppLocale } from '@/i18n/routing';
import { cn } from '@/lib/utils';

const SHORT: Record<AppLocale, string> = { 'en-US': 'EN', 'pt-BR': 'PT' };

/**
 * Switches language on the same page — `/pt-BR/analytics?language=ja`
 * becomes `/analytics?language=ja`, never the home page (docs/07-I18N.md).
 * next-intl writes the NEXT_LOCALE cookie, so the choice sticks.
 */
export function LocaleSwitch({ className }: { className?: string }) {
  const t = useTranslations('locale');
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function switchTo(next: AppLocale) {
    const qs = searchParams.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: next, scroll: false });
    });
  }

  return (
    <div
      role="group"
      aria-label={t('label')}
      className={cn('flex items-center rounded-md border border-border p-0.5', pending && 'opacity-60', className)}
    >
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          onClick={() => l !== locale && switchTo(l)}
          aria-pressed={l === locale}
          title={t(l)}
          className={cn(
            'label-caps rounded-[4px] px-2 py-1 text-[0.6875rem] text-muted-foreground transition-colors hover:text-foreground',
            l === locale && 'bg-secondary text-foreground',
          )}
        >
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
