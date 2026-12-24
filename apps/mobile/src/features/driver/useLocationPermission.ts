import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { logger } from '@/services/logger';
import { useLocationStore } from '@/stores/location';

export type OsPermissionStatus = 'unknown' | 'undetermined' | 'granted' | 'denied';

/**
 * Reads the real OS permission state without prompting, and re-checks when the app returns to the
 * foreground (e.g. after the user flipped the switch in Settings). When access is granted it also
 * refreshes the device position in the location store.
 */
export function useLocationPermission(): { status: OsPermissionStatus; canAskAgain: boolean; recheck: () => Promise<void> } {
  const [state, setState] = useState<{ status: OsPermissionStatus; canAskAgain: boolean }>({ status: 'unknown', canAskAgain: true });

  const recheck = useCallback(async () => {
    try {
      const res = await Location.getForegroundPermissionsAsync();
      const status: OsPermissionStatus = res.status === 'granted' ? 'granted' : res.status === 'denied' ? 'denied' : 'undetermined';
      setState({ status, canAskAgain: res.canAskAgain });
      if (status === 'granted' && !useLocationStore.getState().position) {
        await useLocationStore.getState().refresh();
      }
    } catch (e) {
      logger.warn('location', 'Permission check failed', e);
    }
  }, []);

  useEffect(() => {
    // Async OS query: state is only set after the promise resolves (not synchronously in the effect).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recheck();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recheck();
    });
    // Keep in sync with prompts triggered elsewhere (requestAndLocate).
    const unsubscribe = useLocationStore.subscribe((s, prev) => {
      if (s.permission === prev.permission) return;
      if (s.permission === 'granted') setState((cur) => (cur.status === 'granted' ? cur : { status: 'granted', canAskAgain: true }));
      else if (s.permission === 'denied') recheck();
    });
    return () => {
      sub.remove();
      unsubscribe();
    };
  }, [recheck]);

  return { ...state, recheck };
}
