import { STATION_SORTS, type StationSort } from '@echargex/shared';
import React, { memo } from 'react';
import { ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip } from '@/components/ui';
import { useTheme } from '@/theme';

const SORT_ICONS: Record<StationSort, string> = {
  DISTANCE: 'map-marker-distance',
  POWER: 'lightning-bolt',
  PRICE: 'cash',
  RATING: 'star',
};

export const SortChips = memo(function SortChips({ value, onChange }: { value: StationSort; onChange: (s: StationSort) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={tr('explore.sortBy')}>
      {STATION_SORTS.map((s) => (
        <Chip key={s} testID={`sort-${s}`} label={tr(`sort.${s}`)} icon={SORT_ICONS[s]} selected={value === s} onPress={() => onChange(s)} />
      ))}
    </ScrollView>
  );
});
