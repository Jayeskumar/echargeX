import type { OpeningHours, OpeningPeriod } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** Monday-first week order (ISO), as drivers in India/Europe expect. */
const WEEK: OpeningPeriod['weekday'][] = [1, 2, 3, 4, 5, 6, 0];

export function hoursForDay(hours: OpeningHours, weekday: number): string | null {
  const periods = (hours.periods ?? []).filter((p) => p.weekday === weekday).sort((a, b) => a.open.localeCompare(b.open));
  if (!periods.length) return null;
  return periods.map((p) => `${p.open}–${p.close}`).join(', ');
}

export function OpeningHoursTable({ hours, now = new Date() }: { hours: OpeningHours; now?: Date }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  if (hours.twentyFourSeven) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        <Icon name="hours-24" size={20} color="success" />
        <Text variant="bodyStrong">{tr('details.open247')}</Text>
      </View>
    );
  }
  const today = now.getDay();
  return (
    <View style={{ gap: t.spacing.xs }}>
      {WEEK.map((day) => {
        const isToday = day === today;
        const value = hoursForDay(hours, day) ?? tr('details.closedAllDay');
        const dayName = tr(`weekdays.${day}`);
        return (
          <View
            key={day}
            accessible
            accessibilityLabel={`${dayName}${isToday ? ` (${tr('details.today')})` : ''}: ${value}`}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingVertical: t.spacing.xs,
              paddingHorizontal: t.spacing.sm,
              borderRadius: t.radii.sm,
              backgroundColor: isToday ? t.colors.primarySoft : 'transparent',
            }}
          >
            <Text variant={isToday ? 'bodyStrong' : 'body'} color={isToday ? t.colors.toneFg.brand : 'text'}>
              {dayName}
            </Text>
            <Text variant={isToday ? 'bodyStrong' : 'body'} color={isToday ? t.colors.toneFg.brand : 'textMuted'} tabular>
              {value}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
