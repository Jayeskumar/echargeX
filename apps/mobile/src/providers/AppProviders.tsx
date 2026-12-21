import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import React, { useEffect } from 'react';

import { ThemeProvider } from '@/theme';

import { queryClient, queryPersister, QUERY_CACHE_BUSTER, wireQueryEnvironment } from './queryClient';

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    wireQueryEnvironment();
  }, []);
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: 24 * 60 * 60_000,
        buster: QUERY_CACHE_BUSTER,
        dehydrateOptions: {
          // Never persist vendor/admin or profile data to disk; only public discovery data.
          shouldDehydrateQuery: (q) => q.state.status === 'success' && (q.queryKey[0] === 'stations' || q.queryKey[0] === 'vendors'),
        },
      }}
    >
      <ThemeProvider>{children}</ThemeProvider>
    </PersistQueryClientProvider>
  );
}
