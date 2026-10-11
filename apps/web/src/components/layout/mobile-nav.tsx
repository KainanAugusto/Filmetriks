'use client';

import { MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Link } from '@/i18n/navigation';

import { LocaleSwitch } from './locale-switch';
import { NavLinks } from './nav-links';

/** Below `md` the sections move into a sheet; search and theme stay in the bar. */
export function MobileNav() {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" aria-label={t('openMenu')} />}>
        <MenuIcon aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="w-72 gap-0">
        <SheetHeader className="border-b border-border">
          <SheetTitle>
            <Link href="/" onClick={() => setOpen(false)} className="font-cartela text-2xl italic">
              Filmetriks
            </Link>
          </SheetTitle>
        </SheetHeader>
        <nav aria-label={t('primary')} className="p-2">
          <NavLinks orientation="vertical" onNavigate={() => setOpen(false)} />
        </nav>
        <div className="mt-auto border-t border-border p-4">
          <Suspense>
            <LocaleSwitch className="w-fit" />
          </Suspense>
        </div>
      </SheetContent>
    </Sheet>
  );
}
