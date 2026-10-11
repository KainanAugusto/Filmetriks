'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Client-side fetching for the interactive pieces (header search,
 * /discover, /compare, the map panel, the watch-region switch) — always our
 * own API. `retry: 2` per docs/09-CONVENCOES.md; a validation error (4xx)
 * is not retried, since asking again can't change the answer.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (failureCount, error) =>
              failureCount < 2 &&
              !(error instanceof Error && 'status' in error && typeof error.status === 'number' && error.status < 500),
            refetchOnWindowFocus: false,
          },
          mutations: { retry: 1 },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
