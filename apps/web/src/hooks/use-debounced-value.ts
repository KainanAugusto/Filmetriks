'use client';

import { useEffect, useState } from 'react';

/** No dependency justifies a debounce library for one input (docs/09-CONVENCOES.md). */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
