import type { Vendor } from '@echargex/shared';
import { format } from 'date-fns';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Avatar, Card, Icon, Text } from '@/components/ui';
import { VendorStatusBadge } from '@/features/vendor/components/VendorStatusBadge';
import { useTheme } from '@/theme';

export function formatDay(iso: string): string {
  try {
    return format(new Date(iso), 'd MMM yyyy');
  } catch {
    return '';
  }
}

export const AdminVendorRow = React.memo(function AdminVendorRow({ vendor, onPress }: { vendor: Vendor; onPress: (id: string) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  return (
    <Card
      padding="md"
      onPress={() => onPress(vendor.id)}
      testID={`admin-vendor-${vendor.id}`}
      accessibilityLabel={tr('console.rowA11y', { name: vendor.name, legalName: vendor.legalName, status: vendor.status, count: vendor.stationCount })}
      accessibilityHint={tr('console.rowHint')}
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
        <Avatar name={vendor.name} uri={vendor.logoUrl} color={vendor.brandColor} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          {/* The badge wraps under the name on narrow screens instead of truncating it. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.spacing.sm, rowGap: 4 }}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {vendor.name}
            </Text>
            <VendorStatusBadge status={vendor.status} size="sm" />
          </View>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {vendor.legalName}
          </Text>
          <Text variant="mono" color="textMuted" numberOfLines={1}>
            {vendor.taxId}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
            <Text variant="caption" color="textSubtle">
              {tr('console.registered', { date: formatDay(vendor.createdAt) })}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="ev-station" size={14} color="textSubtle" />
              <Text variant="caption" color="textSubtle">
                {tr('console.stations', { count: vendor.stationCount })}
              </Text>
            </View>
          </View>
        </View>
        <Icon name="chevron-right" size={22} color="textSubtle" />
      </View>
    </Card>
  );
});
