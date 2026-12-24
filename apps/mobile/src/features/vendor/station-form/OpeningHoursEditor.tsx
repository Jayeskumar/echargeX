import React from 'react';
import { Controller, useFormState, useWatch, type Control, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import { Button, Text, TextField } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { SwitchRow } from '../components/FormBits';
import type { StationFormValues } from './schema';

/** Formats raw digits into "HH:mm" as the user types ("0830" → "08:30"). */
export function maskTime(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function TimeInput({ control, name, label }: { control: Control<StationFormValues>; name: `hours.${number}.open` | `hours.${number}.close`; label: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error } }) => (
        <TextField
          ref={ref}
          value={value}
          onChangeText={(v) => onChange(maskTime(v))}
          onBlur={onBlur}
          error={error?.message}
          placeholder="HH:mm"
          keyboardType="number-pad"
          maxLength={5}
          accessibilityLabel={label}
          containerStyle={{ flex: 1 }}
        />
      )}
    />
  );
}

export function OpeningHoursEditor({
  control,
  setValue,
  getValues,
}: {
  control: Control<StationFormValues>;
  setValue: UseFormSetValue<StationFormValues>;
  getValues: UseFormGetValues<StationFormValues>;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const twentyFourSeven = useWatch({ control, name: 'twentyFourSeven' });
  const hours = useWatch({ control, name: 'hours' });
  const { errors } = useFormState({ control, name: 'hours' });
  const rootError = errors.hours?.root?.message ?? errors.hours?.message;

  const copyFirstToAll = () => {
    const rows = getValues('hours');
    const source = rows.find((r) => r.enabled) ?? rows[0]!;
    setValue(
      'hours',
      rows.map((r) => ({ ...r, enabled: source.enabled, open: source.open, close: source.close })),
      { shouldDirty: true, shouldValidate: true },
    );
    haptics.success();
  };

  return (
    <View style={{ gap: t.spacing.md }}>
      <Controller
        control={control}
        name="twentyFourSeven"
        render={({ field: { value, onChange } }) => (
          <SwitchRow testID="switch-247" label={tr('form.hours.open247')} description={tr('form.hours.open247Help')} value={value} onChange={onChange} />
        )}
      />
      {!twentyFourSeven ? (
        <View style={{ gap: t.spacing.sm }}>
          {hours.map((row, i) => (
            <View key={row.weekday} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm }}>
              <View style={{ width: 56, minHeight: 48, justifyContent: 'center' }}>
                <Text variant="bodyStrong">{tr(`form.hours.days.${row.weekday}`)}</Text>
              </View>
              <View style={{ minHeight: 48, justifyContent: 'center' }}>
                <Controller
                  control={control}
                  name={`hours.${i}.enabled`}
                  render={({ field: { value, onChange } }) => (
                    <Switch
                      value={value}
                      onValueChange={(v) => {
                        haptics.selection();
                        onChange(v);
                      }}
                      accessibilityLabel={tr('form.hours.dayOpenA11y', { day: tr(`form.hours.daysLong.${row.weekday}`) })}
                      trackColor={{ true: t.colors.primary, false: t.colors.borderStrong }}
                      thumbColor={t.colors.surface}
                    />
                  )}
                />
              </View>
              {row.enabled ? (
                <>
                  <TimeInput control={control} name={`hours.${i}.open`} label={tr('form.hours.opensA11y', { day: tr(`form.hours.daysLong.${row.weekday}`) })} />
                  <View style={{ minHeight: 48, justifyContent: 'center' }}>
                    <Text color="textMuted">–</Text>
                  </View>
                  <TimeInput control={control} name={`hours.${i}.close`} label={tr('form.hours.closesA11y', { day: tr(`form.hours.daysLong.${row.weekday}`) })} />
                </>
              ) : (
                <View style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}>
                  <Text variant="callout" color="textMuted">
                    {tr('form.hours.closed')}
                  </Text>
                </View>
              )}
            </View>
          ))}
          {rootError ? (
            <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
              {rootError}
            </Text>
          ) : null}
          <Text variant="caption" color="textMuted">
            {tr('form.hours.help')}
          </Text>
          <Button size="sm" variant="outline" leftIcon="content-copy" title={tr('form.hours.copyToAll')} onPress={copyFirstToAll} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
    </View>
  );
}
