import { Skeleton } from '@/components/ui/skeleton';

/** A film page in outline: the title card, then the ficha and the score panel. */
export default function Loading() {
  return (
    <div aria-busy aria-hidden>
      <Skeleton className="h-[60vh] w-full rounded-none" />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 pt-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:px-10">
        <div className="space-y-6">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
        <Skeleton className="hidden aspect-2/3 w-full rounded-md lg:block" />
      </div>
    </div>
  );
}
