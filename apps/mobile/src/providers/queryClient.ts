import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { isApiError } from '@/api/errors';
import { logger } from '@/services/logger';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60_000, // keep for offline use
      retry: (failureCount, error) => {
        if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: false,
      onError: (error) => logger.warn('mutation', 'Mutation failed', error),
    },
  },
});

/** Persist the query cache so the last results are available offline / on cold start. */
export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'ecx.query-cache',
  throttleTime: 2000,
});

export const QUERY_CACHE_BUSTER = 'v1';

let wired = false;
/** Connect TanStack Query to React Native connectivity & app-state (call once). */
export function wireQueryEnvironment(): void {
  if (wired) return;
  wired = true;
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    }),
  );
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
  }
}
