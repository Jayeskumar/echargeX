import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export interface StatusBreakdown {
  available: number;
  occupied: number;
  outOfService: number;
  /** Connectors with unknown status (total − the three above). */
  unknown: number;
}

/**
 * Segmented bar of live connector states with a labelled legend (status colour + icon + label +
 * count, never colour alone). Segments are separated by a 2 px surface gap.
 */
export function StatusBreakdownBar({ value }: { value: StatusBreakdown }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const items = [
    { key: 'available', count: value.available, color: t.colors.status.available, icon: 'check-circle', label: tr('status.available') },
    { key: 'occupied', count: value.occupied, color: t.colors.status.busy, icon: 'timer-sand', label: tr('status.occupied') },
    { key: 'outOfService', count: value.outOfService, color: t.colors.status.offline, icon: 'close-octagon', label: tr('status.outOfService') },
    { key: 'unknown', count: value.unknown, color: t.colors.status.unknown, icon: 'help-circle', label: tr('status.unknown') },
  ];
  const total = items.reduce((s, i) => s + i.count, 0);
  const summary = items
    .filter((i) => i.count > 0 || i.key !== 'unknown')
    .map((i) => `${i.label} ${i.count}`)
    .join(', ');

  return (
    <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={tr('status.breakdownA11y', { total, summary })}>
      <View
        style={{
          flexDirection: 'row',
          height: 14,
          borderRadius: t.radii.pill,
          overflow: 'hidden',
          backgroundColor: t.colors.surfaceAlt,
          gap: 2,
        }}
      >
        {total > 0
          ? items.filter((i) => i.count > 0).map((i) => <View key={i.key} style={{ flex: i.count, backgroundColor: i.color }} />)
          : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: t.spacing.lg, rowGap: t.spacing.sm }}>
        {items
          .filter((i) => i.key !== 'unknown' || i.count > 0)
          .map((i) => (
            <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
              <Icon name={i.icon} size={14} color={i.color} />
              <Text variant="caption" color="textMuted">
                {i.label}
              </Text>
              <Text variant="captionStrong" tabular>
                {i.count}
              </Text>
            </View>
          ))}
      </View>
    </View>
  );
}
