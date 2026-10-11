'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';

/**
 * The theme script must run from the server HTML, before first paint. When
 * the [locale] layout re-renders on the client (switching language), React
 * 19 would otherwise warn about rendering an executable <script>; on the
 * client it is marked as data — it already ran — and next-themes renders it
 * with `suppressHydrationWarning`, so the differing type is expected.
 */
const scriptProps = typeof window === 'undefined' ? undefined : ({ type: 'application/json' } as const);

/**
 * Dark is the default — the projection booth (docs/design.md). The light
 * theme, the printed program, is one click away in the header; the choice
 * is remembered by next-themes.
 */
export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      scriptProps={scriptProps}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
