import React, { memo } from 'react';
import { ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip } from '@/components/ui';
import { useFiltersStore } from '@/stores/filters';
import { useTheme } from '@/theme';

import { QUICK_FILTERS } from './quickFilters';

/** Horizontally scrollable one-tap filters, bound to the persisted filter store. */
export const QuickFilterBar = memo(function QuickFilterBar({ elevated }: { elevated?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const filters = useFiltersStore((s) => s.filters);
  const setFilters = useFiltersStore((s) => s.setFilters);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: t.spacing.sm, paddingHorizontal: t.layout.screenPadding, paddingVertical: t.spacing.xs }}
    >
      {QUICK_FILTERS.map((q) => (
        <Chip
          key={q.id}
          testID={`quick-filter-${q.id}`}
          label={tr(q.labelKey)}
          icon={q.icon}
          selected={q.isActive(filters)}
          onPress={() => setFilters(q.toggle(useFiltersStore.getState().filters))}
          style={elevated ? t.elevation(t.isDark ? 0 : 1) : undefined}
        />
      ))}
    </ScrollView>
  );
});
