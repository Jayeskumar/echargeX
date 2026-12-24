import { router } from 'expo-router';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useLogout } from '@/api/hooks/auth';
import i18n from '@/i18n';

/** Confirms, signs out (server + local session) and returns to the app entry route. */
export function useVendorSignOut(options: { confirm?: boolean } = {}) {
  const logout = useLogout();
  const confirm = options.confirm ?? true;
  return useCallback(() => {
    const run = () => logout.mutate(undefined, { onSettled: () => router.replace('/') });
    if (!confirm) {
      run();
      return;
    }
    Alert.alert(i18n.t('vendor:account.signOutTitle'), i18n.t('vendor:account.signOutBody'), [
      { text: i18n.t('common:actions.cancel'), style: 'cancel' },
      { text: i18n.t('common:actions.signOut'), style: 'destructive', onPress: run },
    ]);
  }, [logout, confirm]);
}
