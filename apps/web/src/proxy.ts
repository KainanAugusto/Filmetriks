import createMiddleware from 'next-intl/middleware';

import { routing } from './i18n/routing';

/**
 * Next 16 renamed `middleware.ts` to `proxy.ts` (exported function `proxy`,
 * not `middleware`) — see CLAUDE.md's version-trap notes. This negotiates
 * locale from the `NEXT_LOCALE` cookie first, then `Accept-Language`, never
 * IP geolocation (docs/07-I18N.md — a VPN or shared IP gives the wrong
 * answer; the browser's own language preference doesn't).
 */
export default createMiddleware(routing);

export const config = {
  // The explicit root also matches a basePath without its trailing slash.
  matcher: ['/', '/((?!api|_next|_vercel|opengraph-image|.*\\..*).*)'],
};
