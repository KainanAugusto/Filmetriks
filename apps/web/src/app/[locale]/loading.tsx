import { Skeleton } from '@/components/ui/skeleton';

/** The page frame while the server asks our API — the same rhythm as every section page. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 pt-12 pb-8 sm:px-6 lg:px-10" aria-busy aria-hidden>
      <div className="max-w-3xl space-y-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-16 w-full max-w-xl" />
        <Skeleton className="h-4 w-full max-w-lg" />
      </div>
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
