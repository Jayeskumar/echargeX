import type { AuthSession, AuthTokens, User } from '@echargex/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { logger } from '@/services/logger';
import { secureStorage } from '@/services/secureStorage';

import { zustandStorage } from './storage';

const TOKENS_KEY = 'ecx.tokens';

interface SessionState {
  /** True once user (AsyncStorage) and tokens (SecureStore) have been restored. */
  hydrated: boolean;
  user: User | null;
  tokens: AuthTokens | null;
  setSession(session: AuthSession): void;
  setUser(user: User): void;
  setTokens(tokens: AuthTokens): void;
  clear(): void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      hydrated: false,
      user: null,
      tokens: null,
      setSession: ({ user, tokens }) => {
        set({ user, tokens });
        secureStorage.set(TOKENS_KEY, JSON.stringify(tokens)).catch((e) => logger.error('session', 'Persist tokens failed', e));
      },
      setUser: (user) => set({ user }),
      setTokens: (tokens) => {
        set({ tokens });
        secureStorage.set(TOKENS_KEY, JSON.stringify(tokens)).catch((e) => logger.error('session', 'Persist tokens failed', e));
      },
      clear: () => {
        set({ user: null, tokens: null });
        secureStorage.remove(TOKENS_KEY).catch(() => undefined);
      },
    }),
    {
      name: 'ecx.session',
      version: 1,
      storage: zustandStorage,
      // Only the (non-secret) user profile goes to AsyncStorage; tokens live in SecureStore.
      partialize: (s) => ({ user: s.user }),
      onRehydrateStorage: () => () => {
        secureStorage
          .get(TOKENS_KEY)
          .then((raw) => {
            const tokens = raw ? (JSON.parse(raw) as AuthTokens) : null;
            const { user } = useSessionStore.getState();
            // A user without tokens (or vice versa) is an inconsistent state → treat as signed out.
            if (user && tokens) useSessionStore.setState({ tokens, hydrated: true });
            else useSessionStore.setState({ user: null, tokens: null, hydrated: true });
          })
          .catch((e) => {
            logger.error('session', 'Token restore failed', e);
            useSessionStore.setState({ user: null, tokens: null, hydrated: true });
          });
      },
    },
  ),
);

/** Convenience selectors */
export const selectIsSignedIn = (s: SessionState) => !!s.user && !!s.tokens;
export const selectRole = (s: SessionState) => s.user?.role ?? null;
