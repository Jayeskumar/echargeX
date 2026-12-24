import React from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Banner, Button, Icon, IconButton, Text } from '@/components/ui';
import { logger } from '@/services/logger';
import { useTheme } from '@/theme';

/** Friendly pre-prompt shown before the OS location dialog (first visit to Explore only). */
export function LocationPrimerCard({ onAllow, onLater, loading }: { onAllow: () => void; onLater: () => void; loading?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  return (
    <View
      testID="location-primer"
      style={{
        marginHorizontal: t.layout.screenPadding,
        padding: t.spacing.lg,
        gap: t.spacing.md,
        borderRadius: t.radii.lg,
        backgroundColor: t.colors.surface,
        borderWidth: t.isDark ? 1 : 0,
        borderColor: t.colors.border,
        ...t.elevation(2),
      }}
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' }}>
        <View
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="crosshairs-gps" size={24} color={t.colors.toneFg.brand} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title" accessibilityRole="header">
            {tr('location.primerTitle')}
          </Text>
          <Text variant="callout" color="textMuted">
            {tr('location.primerMessage')}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <Button title={tr('location.primerLater')} variant="ghost" size="sm" onPress={onLater} style={{ flex: 1 }} />
        <Button title={tr('location.primerAllow')} size="sm" leftIcon="crosshairs-gps" onPress={onAllow} loading={loading} style={{ flex: 2 }} testID="location-allow" />
      </View>
    </View>
  );
}

export function openAppSettings(): void {
  Linking.openSettings().catch((e) => logger.warn('linking', 'Unable to open settings', e));
}

/** Explains the Bengaluru fallback when location access is denied, with a shortcut to Settings. */
export function LocationDeniedBanner({ onDismiss }: { onDismiss: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  return (
    <View testID="location-denied" style={{ marginHorizontal: t.layout.screenPadding, borderRadius: t.radii.md, ...t.elevation(2) }}>
      <Banner
        tone="warning"
        icon="map-marker-off"
        title={tr('location.deniedTitle')}
        message={tr('location.deniedMessage')}
        actionLabel={tr('location.openSettings')}
        onAction={openAppSettings}
        style={{ paddingRight: 44 }}
      />
      <IconButton
        icon="close"
        size={18}
        accessibilityLabel={tr('location.dismiss')}
        onPress={onDismiss}
        color={t.colors.toneFg.warning}
        style={{ position: 'absolute', top: 0, right: 0 }}
      />
    </View>
  );
}
