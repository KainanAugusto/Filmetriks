import { Skeleton } from '@/components/ui/skeleton';

/** A retrospective in outline: portrait and name, then the numbers. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 pt-16 sm:px-6 lg:px-10" aria-busy aria-hidden>
      <div className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
        <Skeleton className="aspect-2/3 w-40 rounded-xl sm:w-48 md:w-full" />
        <div className="space-y-4">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-20 w-full max-w-xl" />
          <Skeleton className="h-4 w-80" />
          <Skeleton className="mt-8 h-32 w-full max-w-3xl" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}
