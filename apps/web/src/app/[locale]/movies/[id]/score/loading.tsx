import { Skeleton } from '@/components/ui/skeleton';

/** The calculation page in outline: number, formula, then the chapters. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 pt-12 sm:px-6 lg:px-10" aria-busy aria-hidden>
      <div className="flex items-end justify-between gap-6">
        <div className="space-y-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-12 w-72" />
        </div>
        <Skeleton className="h-20 w-32" />
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}
