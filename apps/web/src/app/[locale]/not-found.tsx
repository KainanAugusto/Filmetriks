import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

/** Rendered by `notFound()` anywhere under [locale] — inside the layout, so it keeps the theme, header and search. */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  const tNav = await getTranslations('nav');

  return (
    <section className="mx-auto max-w-3xl px-4 py-24 sm:px-6 sm:py-32">
      <p className="label-caps text-tungsten">{t('eyebrow')}</p>
      <h1 className="font-cartela mt-4 text-5xl leading-[0.95] sm:text-7xl">{t('title')}</h1>
      <p className="mt-6 max-w-xl text-lg text-muted-foreground">{t('body')}</p>
      <p className="mt-2 font-mono text-sm text-muted-foreground">⌘K · {tNav('search')}</p>
      <Link href="/" className={buttonVariants({ variant: 'outline', className: 'mt-8' })}>
        {t('home')}
      </Link>
    </section>
  );
}
