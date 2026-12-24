import type { StationSearchResult } from '@echargex/shared';
import React, { memo } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Icon, IconButton, Text } from '@/components/ui';
import { AvailabilityPill } from '@/features/station/AvailabilityPill';
import { useTheme } from '@/theme';
import { formatDistance, formatPower, formatPricePerKwh, type DistanceUnit } from '@/utils/format';

export interface StationPeekCardProps {
  station: StationSearchResult;
  brandColor?: string;
  distanceUnit: DistanceUnit;
  onNavigate: (station: StationSearchResult) => void;
  onDetails: (station: StationSearchResult) => void;
  onClose: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}

/** Bottom "peek" card for the station selected on the map. */
export const StationPeekCard = memo(function StationPeekCard({
  station,
  brandColor,
  distanceUnit,
  onNavigate,
  onDetails,
  onClose,
  onLayout,
}: StationPeekCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const open = station.openingHours.twentyFourSeven ? tr('card.open247') : station.isOpenNow ? tr('card.open') : tr('card.closed');
  const distance = station.distanceKm > 0 ? formatDistance(station.distanceKm, distanceUnit) : null;
  return (
    <View
      testID="station-peek"
      onLayout={onLayout}
      accessibilityViewIsModal={false}
      style={{
        marginHorizontal: t.spacing.md,
        padding: t.spacing.lg,
        gap: t.spacing.md,
        borderRadius: t.radii.xl,
        backgroundColor: t.colors.surface,
        borderWidth: t.isDark ? 1 : 0,
        borderColor: t.colors.border,
        ...t.elevation(3),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${station.name}, ${station.vendorName}${distance ? `, ${distance}` : ''}`}
        accessibilityHint={tr('card.a11yHint')}
        onPress={() => onDetails(station)}
        style={{ gap: t.spacing.xs, paddingRight: 36 }}
      >
        <Text variant="h3" numberOfLines={2}>
          {station.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs + 2 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: brandColor ?? t.colors.neutral }} />
          <Text variant="callout" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {station.vendorName}
          </Text>
          {station.isVerified ? <Icon name="check-decagram" size={14} color="info" /> : null}
          {distance ? (
            <Text variant="callout" color="textMuted" tabular>
              · {distance}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <IconButton
        icon="close"
        size={20}
        accessibilityLabel={tr('peek.close')}
        onPress={onClose}
        style={{ position: 'absolute', top: t.spacing.xs, right: t.spacing.xs }}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.md }}>
        <AvailabilityPill availability={station.availability} size="md" />
        <Stat icon="lightning-bolt" label={formatPower(station.maxPowerKw)} />
        <Stat icon="cash" label={formatPricePerKwh(station.minPricePerKwh, station.currency ?? undefined)} />
        <Stat icon="clock-outline" label={open} color={station.isOpenNow ? 'success' : 'danger'} />
      </View>

      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <Button
          testID="peek-navigate"
          title={tr('peek.navigate')}
          leftIcon="navigation-variant"
          onPress={() => onNavigate(station)}
          style={{ flex: 1 }}
        />
        <Button
          testID="peek-details"
          title={tr('peek.details')}
          variant="outline"
          rightIcon="chevron-right"
          onPress={() => onDetails(station)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
});

function Stat({ icon, label, color = 'text' }: { icon: string; label: string; color?: 'text' | 'success' | 'danger' }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Icon name={icon} size={16} color={color === 'text' ? 'textMuted' : color} />
      <Text variant="captionStrong" color={color} tabular>
        {label}
      </Text>
    </View>
  );
}
