import { router, usePathname } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { analytics } from '@/services/analytics';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';

/**
 * Gate an action behind sign-in. Returns a function that yields true when the user is signed in;
 * otherwise it explains why and offers to navigate to /sign-in (returning to the current screen afterwards).
 *
 *   const requireAuth = useRequireAuth();
 *   onPress={() => requireAuth('save favourites') && toggleFavorite()}
 *
 * `purpose` is a short, already-localised verb phrase ("save favourites", "write a review").
 */
export function useRequireAuth() {
  const signedIn = useSessionStore(selectIsSignedIn);
  const pathname = usePathname();
  const { t } = useTranslation('auth');
  return useCallback(
    (purpose?: string): boolean => {
      if (signedIn) return true;
      analytics.track('auth_gate_shown', { purpose: purpose ?? null, route: pathname });
      Alert.alert(
        t('gate.title'),
        purpose ? t('gate.messageWithPurpose', { purpose }) : t('gate.message'),
        [
          { text: t('gate.notNow'), style: 'cancel' },
          { text: t('gate.signUp'), onPress: () => router.push({ pathname: '/sign-up', params: { redirect: pathname } }) },
          { text: t('gate.signIn'), style: 'default', onPress: () => router.push({ pathname: '/sign-in', params: { redirect: pathname } }) },
        ],
        { cancelable: true },
      );
      return false;
    },
    [signedIn, pathname, t],
  );
}
