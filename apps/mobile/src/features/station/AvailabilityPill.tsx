import type { AvailabilitySummary } from '@echargex/shared';
import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { StatusDot, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { availabilityTone } from './stationUtils';

export interface AvailabilityPillProps {
  availability: AvailabilitySummary;
  size?: 'sm' | 'md';
}

/** "● 3/4 available" pill tinted by the station's aggregated status. */
export const AvailabilityPill = memo(function AvailabilityPill({ availability, size = 'sm' }: AvailabilityPillProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const tone = availabilityTone(availability.status);
  const label =
    availability.total > 0
      ? tr('card.available', { available: availability.available, total: availability.total })
      : tr('card.noConnectors');
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: t.spacing.xs + 1,
        backgroundColor: t.colors.toneBg[tone],
        borderRadius: t.radii.pill,
        paddingHorizontal: size === 'sm' ? t.spacing.sm : t.spacing.md,
        paddingVertical: size === 'sm' ? 2 : t.spacing.xs,
      }}
    >
      <StatusDot status={availability.status} size={size === 'sm' ? 8 : 10} />
      <Text variant={size === 'sm' ? 'captionStrong' : 'label'} color={t.colors.toneFg[tone]} tabular numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});
