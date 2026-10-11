import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * A section-level failure in the interface's own voice, with a retry —
 * never a stack trace, never a blank page (docs/06-PAGINAS-E-UX.md).
 */
export async function ErrorNotice({
  title,
  body,
  retryHref,
  className,
}: {
  title: string;
  body: string;
  retryHref?: string;
  className?: string;
}) {
  const t = await getTranslations('common');

  return (
    <div className={cn('rounded-xl border border-destructive/30 bg-destructive/5 p-6', className)} role="status">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      {retryHref && (
        <Link href={retryHref} className="mt-4 inline-block text-sm underline underline-offset-4">
          {t('retry')}
        </Link>
      )}
    </div>
  );
}
