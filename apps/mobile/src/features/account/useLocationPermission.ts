import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { logger } from '@/services/logger';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unknown';

/** Live foreground-location permission status (re-checked when the app returns from system settings). */
export function useLocationPermission(): { status: PermissionStatus; canAskAgain: boolean; refresh: () => void } {
  const [status, setStatus] = useState<PermissionStatus>('unknown');
  const [canAskAgain, setCanAskAgain] = useState(true);

  const refresh = useCallback(() => {
    Location.getForegroundPermissionsAsync()
      .then((res) => {
        setStatus(res.status === 'granted' ? 'granted' : res.status === 'denied' ? 'denied' : 'undetermined');
        setCanAskAgain(res.canAskAgain);
      })
      .catch((e: unknown) => {
        logger.warn('settings', 'Unable to read location permission', e);
        setStatus('unknown');
      });
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return { status, canAskAgain, refresh };
}
