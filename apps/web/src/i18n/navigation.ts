import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

/**
 * Locale-aware `Link`/`useRouter`/etc. Always import these instead of
 * `next/link` and `next/navigation` directly — the plain versions drop the
 * locale prefix and silently bounce the user back to English
 * (docs/07-I18N.md).
 */
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
