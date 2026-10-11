import { defineRouting } from 'next-intl/routing';

/**
 * Two locales, `en-US` default. `localePrefix: 'as-needed'` means en-US
 * routes have no prefix and pt-BR routes are prefixed with `/pt-BR` — see
 * docs/07-I18N.md.
 */
export const routing = defineRouting({
  locales: ['en-US', 'pt-BR'],
  defaultLocale: 'en-US',
  localePrefix: 'as-needed',
});

export type AppLocale = (typeof routing.locales)[number];
