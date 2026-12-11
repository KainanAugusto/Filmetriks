import createMiddleware from 'next-intl/middleware';

import { routing } from './i18n/routing';

/**
 * Next 16 renamed `middleware.ts` to `proxy.ts` (exported function `proxy`,
 * not `middleware`) — see CLAUDE.md's version-trap notes. Locale detection is
 * off (`localeDetection: false`): `/` always serves English and Portuguese is
 * the explicit `/pt-BR` prefix, never IP geolocation (docs/07-I18N.md).
 */
export default createMiddleware(routing);

export const config = {
  // The explicit root also matches a basePath without its trailing slash.
  matcher: ['/', '/((?!api|_next|_vercel|opengraph-image|.*\\..*).*)'],
};
