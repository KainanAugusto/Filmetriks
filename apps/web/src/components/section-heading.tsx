import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * A program-section heading: condensed eyebrow, title-card title, one line
 * of context. `action` sits on the right (a "see all" link, a source label).
 */
export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  action,
  as: Tag = 'h2',
  className,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
      <div className="max-w-2xl">
        {eyebrow && <p className="label-caps text-tungsten">{eyebrow}</p>}
        <Tag id={id} className="font-cartela mt-1.5 scroll-mt-24 text-3xl leading-tight sm:text-4xl">
          {title}
        </Tag>
        {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** The source label every chart carries — which of the two scales it is on. */
export function SourceLabel({ children }: { children: ReactNode }) {
  return (
    <span className="label-caps inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[0.625rem] text-muted-foreground">
      <span aria-hidden className="size-1.5 rounded-full bg-tungsten" />
      {children}
    </span>
  );
}
