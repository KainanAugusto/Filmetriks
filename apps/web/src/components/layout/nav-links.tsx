'use client';

import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { NAV_ITEMS } from './nav-items';

/** Program-style section links; the current section is marked, not just recolored. */
export function NavLinks({
  className,
  onNavigate,
  orientation = 'horizontal',
}: {
  className?: string;
  onNavigate?: () => void;
  orientation?: 'horizontal' | 'vertical';
}) {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <ul
      className={cn(
        'flex',
        orientation === 'horizontal' ? 'items-center gap-1' : 'flex-col gap-1',
        className,
      )}
    >
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'label-caps relative block rounded-md px-2.5 py-2 text-[0.75rem] text-muted-foreground transition-colors hover:text-foreground',
                orientation === 'vertical' && 'px-3 py-3 text-sm',
                active &&
                  'text-foreground after:absolute after:inset-x-2.5 after:-bottom-px after:h-px after:bg-tungsten',
              )}
            >
              {t(item.key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
