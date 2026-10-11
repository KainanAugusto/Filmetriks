import { notFound } from 'next/navigation';

/**
 * Any path under a locale that matches no route ends here, so the localized
 * not-found.tsx renders inside the layout — the root layout is the dynamic
 * `[locale]` segment, which is why a global-not-found isn't used.
 */
export default function CatchAll() {
  notFound();
}
