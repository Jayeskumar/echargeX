import { format } from 'date-fns';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { buildBookingDays, buildTimeSlots, type BookingDay } from './bookingLogic';

export interface SlotPickerProps {
  nowMs: number;
  dayKey: string;
  onDayChange: (day: BookingDay) => void;
  valueMs: number | undefined;
  onChange: (ms: number) => void;
  error?: string;
}

/** Date strip (next 7 days) + hourly time-slot grid, built from design-system tokens. */
export function SlotPicker({ nowMs, dayKey, onDayChange, valueMs, onChange, error }: SlotPickerProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const days = useMemo(() => buildBookingDays(nowMs, 7), [nowMs]);
  const day = days.find((d) => d.key === dayKey) ?? days[0]!;
  const slots = useMemo(() => buildTimeSlots(day.startMs, nowMs), [day.startMs, nowMs]);

  return (
    <View style={{ gap: t.spacing.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.sm }} accessibilityRole="tablist">
        {days.map((d) => {
          const selected = d.key === day.key;
          const date = new Date(d.startMs);
          const weekday = d.isToday ? tr('booking.today') : format(date, 'EEE');
          return (
            <Pressable
              key={d.key}
              testID={`day-${d.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={format(date, 'EEEE d MMMM')}
              onPress={() => {
                haptics.selection();
                onDayChange(d);
              }}
              style={{
                width: 60,
                minHeight: 68,
                paddingVertical: t.spacing.sm,
                borderRadius: t.radii.lg,
                alignItems: 'center',
                justifyContent: 'center',
                gap: t.spacing.xxs,
                borderWidth: 1,
                borderColor: selected ? t.colors.primary : t.colors.border,
                backgroundColor: selected ? t.colors.primary : t.colors.surface,
              }}
            >
              <Text variant="caption" color={selected ? t.colors.onPrimary : 'textMuted'}>
                {weekday}
              </Text>
              <Text variant="h3" color={selected ? t.colors.onPrimary : 'text'} tabular>
                {format(date, 'd')}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {slots.length === 0 ? (
        <Text variant="callout" color="textMuted">
          {tr('booking.noSlots')}
        </Text>
      ) : (
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {slots.map((s) => {
            const selected = s.startMs === valueMs;
            return (
              <Pressable
                key={s.startMs}
                testID={`slot-${s.label}`}
                accessibilityRole="radio"
                accessibilityState={{ selected, checked: selected }}
                accessibilityLabel={format(new Date(s.startMs), 'h:mm a')}
                onPress={() => {
                  haptics.selection();
                  onChange(s.startMs);
                }}
                style={{
                  minWidth: 76,
                  minHeight: t.layout.minTouchTarget,
                  paddingHorizontal: t.spacing.md,
                  borderRadius: t.radii.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? t.colors.primary : t.colors.border,
                  backgroundColor: selected ? t.colors.primarySoft : t.colors.surface,
                }}
              >
                <Text variant="label" color={selected ? t.colors.toneFg.brand : 'text'} tabular>
                  {format(new Date(s.startMs), 'h:mm a')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
