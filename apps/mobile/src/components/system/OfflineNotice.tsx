import { onlineManager } from '@tanstack/react-query';
import React, { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

function useIsOnline(): boolean {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true,
  );
}

/** Small non-blocking pill shown at the top while the device is offline. */
export function OfflineNotice() {
  const online = useIsOnline();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const { t: tr } = useTranslation('common');
  if (online) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, alignItems: 'center' }}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: t.colors.toneBg.warning,
          paddingHorizontal: t.spacing.md,
          paddingVertical: 6,
          borderRadius: t.radii.pill,
          ...t.elevation(2),
        }}
      >
        <Icon name="wifi-off" size={14} color={t.colors.toneFg.warning} />
        <Text variant="captionStrong" color={t.colors.toneFg.warning}>
          {tr('states.offline')}
        </Text>
      </View>
    </View>
  );
}
