import type { StationSearchResult } from '@echargex/shared';
import { Image } from 'expo-image';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { resolvePhoto } from '@/assets/images';
import { Icon, StatusDot, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatDistance, formatPower, formatPricePerKwh, type DistanceUnit } from '@/utils/format';

export const NEARBY_CARD_WIDTH = 232;

/** Photo-led carousel card for fast chargers near the driver. */
export const NearbyChargerCard = memo(function NearbyChargerCard({ station, onPress, distanceUnit }: { station: StationSearchResult; onPress: (s: StationSearchResult) => void; distanceUnit: DistanceUnit }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const distance = station.distanceKm > 0 ? formatDistance(station.distanceKm, distanceUnit) : '';
  const avail = tr('card.available', { available: station.availability.available, total: station.availability.total });
  return (
    <Pressable
      testID={`nearby-${station.id}`}
      accessibilityRole="button"
      accessibilityLabel={tr('home.nearbyA11y', { name: station.name, distance, power: formatPower(station.maxPowerKw), availability: avail })}
      onPress={() => onPress(station)}
      style={({ pressed }) => ({
        width: NEARBY_CARD_WIDTH,
        borderRadius: t.radii.lg,
        overflow: 'hidden',
        backgroundColor: t.colors.surface,
        borderWidth: 1,
        borderColor: t.colors.border,
        opacity: pressed ? 0.92 : 1,
      })}
    >
      <View>
        <Image source={resolvePhoto(station.photos[0])} style={{ width: '100%', height: 112 }} contentFit="cover" cachePolicy="memory-disk" transition={150} accessibilityIgnoresInvertColors />
        <View
          style={{
            position: 'absolute',
            top: t.spacing.sm,
            left: t.spacing.sm,
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.spacing.xxs,
            paddingHorizontal: t.spacing.sm,
            paddingVertical: t.spacing.xxs,
            borderRadius: t.radii.pill,
            backgroundColor: t.colors.surface,
          }}
        >
          <Icon name="lightning-bolt" size={14} color="primary" />
          <Text variant="captionStrong">{formatPower(station.maxPowerKw)}</Text>
        </View>
      </View>
      <View style={{ padding: t.spacing.md, gap: t.spacing.xxs }}>
        <Text variant="title" numberOfLines={1}>
          {station.name}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {station.vendorName}
          {distance ? ` · ${distance}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: t.spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
            <StatusDot status={station.availability.status} size={8} />
            <Text variant="captionStrong">{avail}</Text>
          </View>
          <Text variant="caption" color="textMuted">
            {formatPricePerKwh(station.minPricePerKwh, station.currency ?? undefined)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});
