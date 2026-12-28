import { AMENITY_META, type Amenity } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';

/** Two-column grid of amenity tiles. */
export function AmenityGrid({ amenities }: { amenities: Amenity[] }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const enums = useEnumLabels();
  if (!amenities.length) {
    return (
      <Text variant="callout" color="textMuted">
        {tr('details.noAmenities')}
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.spacing.xs }}>
      {amenities.map((a) => {
        const meta = AMENITY_META[a];
        const label = enums.amenity(a);
        return (
          <View key={a} style={{ width: '50%', padding: t.spacing.xs }}>
            <View
              accessible
              accessibilityLabel={label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.spacing.sm,
                padding: t.spacing.sm,
                minHeight: 44,
                borderRadius: t.radii.md,
                backgroundColor: t.colors.surfaceAlt,
              }}
            >
              <Icon name={meta.icon} size={20} color="secondary" />
              <Text variant="callout" style={{ flexShrink: 1 }}>
                {label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
