'use client';

import { SearchIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';

import { OPEN_SEARCH_EVENT } from './search-command';

/** Opens the header's search dialog from anywhere on the page (the home hero, the 404). */
export function OpenSearchButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Button
      size="lg"
      className={className}
      onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
    >
      <SearchIcon aria-hidden />
      {children}
    </Button>
  );
}
