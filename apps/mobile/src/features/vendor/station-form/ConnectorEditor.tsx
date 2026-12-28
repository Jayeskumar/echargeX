import {
  CONNECTOR_META,
  CONNECTOR_STATUS_META,
  CONNECTOR_TYPES,
  POWER_TYPE_META,
  type ConnectorStatus,
  type ConnectorType,
  type PowerType,
} from '@echargex/shared';
import React, { useState } from 'react';
import { Controller, useWatch, type Control, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Button, FormTextField, IconButton, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';

import { ChoiceChips } from '../components/FormBits';
import { defaultPowerFor, maxPowerFor, type StationFormValues } from './schema';

const EDITABLE_STATUSES: ConnectorStatus[] = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'OUT_OF_SERVICE'];

export interface ConnectorEditorProps {
  index: number;
  control: Control<StationFormValues>;
  setValue: UseFormSetValue<StationFormValues>;
  getValues: UseFormGetValues<StationFormValues>;
  onRemove?: () => void;
  onDuplicate?: () => void;
}

export const ConnectorEditor = React.memo(function ConnectorEditor({ index, control, setValue, getValues, onRemove, onDuplicate }: ConnectorEditorProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const type = useWatch({ control, name: `connectors.${index}.type` });
  const powerType = useWatch({ control, name: `connectors.${index}.powerType` });
  const id = useWatch({ control, name: `connectors.${index}.id` });
  const evseId = useWatch({ control, name: `connectors.${index}.evseId` });
  const status = useWatch({ control, name: `connectors.${index}.status` });
  const extrasFilled = ['pricePerMinute', 'sessionFee', 'idleFeePerMinute'].some(
    (k) => (getValues(`connectors.${index}.${k as 'pricePerMinute' | 'sessionFee' | 'idleFeePerMinute'}`) ?? '').trim() !== '',
  );
  const [showExtras, setShowExtras] = useState(extrasFilled);
  const allowedPowerTypes = CONNECTOR_META[type].powerTypes;
  const max = maxPowerFor(powerType);
  const currency = useWatch({ control, name: `connectors.${index}.currency` }) || 'INR';
  const opts = { shouldDirty: true, shouldValidate: true } as const;

  const onTypeChange = (next: ConnectorType) => {
    setValue(`connectors.${index}.type`, next, opts);
    const allowed = CONNECTOR_META[next].powerTypes;
    const nextPower: PowerType = allowed.includes(powerType) ? powerType : allowed[0]!;
    if (nextPower !== powerType) setValue(`connectors.${index}.powerType`, nextPower, opts);
    setValue(`connectors.${index}.maxPowerKw`, String(defaultPowerFor(next, nextPower)), opts);
  };

  const onPowerTypeChange = (next: PowerType) => {
    setValue(`connectors.${index}.powerType`, next, opts);
    const current = Number(getValues(`connectors.${index}.maxPowerKw`));
    if (!Number.isFinite(current) || current > maxPowerFor(next)) {
      setValue(`connectors.${index}.maxPowerKw`, String(defaultPowerFor(type, next)), opts);
    }
  };

  return (
    <View
      testID={`connector-editor-${index}`}
      style={{ borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radii.lg, padding: t.spacing.md, gap: t.spacing.md, backgroundColor: t.colors.surfaceAlt }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {tr('form.connectors.item', { n: index + 1 })}
          </Text>
          {evseId ? (
            <Text variant="mono" color="textMuted" selectable>
              {evseId}
            </Text>
          ) : null}
        </View>
        {onDuplicate ? (
          <IconButton icon="content-duplicate" size={20} accessibilityLabel={tr('form.connectors.duplicateA11y', { n: index + 1 })} onPress={onDuplicate} />
        ) : null}
        {onRemove ? (
          <IconButton icon="trash-can-outline" size={20} color={t.colors.danger} accessibilityLabel={tr('form.connectors.removeA11y', { n: index + 1 })} onPress={onRemove} />
        ) : null}
      </View>

      <ChoiceChips<ConnectorType>
        label={tr('form.connectors.type')}
        scroll
        value={type}
        onChange={onTypeChange}
        options={CONNECTOR_TYPES.map((ct) => ({ value: ct, label: CONNECTOR_META[ct].short ?? CONNECTOR_META[ct].label, icon: CONNECTOR_META[ct].icon }))}
        helper={enums.connectorDescription(type)}
      />
      <Controller
        control={control}
        name={`connectors.${index}.powerType`}
        render={({ fieldState }) => (
          <ChoiceChips<PowerType>
            label={tr('form.connectors.powerType')}
            value={powerType}
            onChange={onPowerTypeChange}
            options={allowedPowerTypes.map((p) => ({ value: p, label: POWER_TYPE_META[p].label, icon: POWER_TYPE_META[p].icon }))}
            error={fieldState.error?.message}
          />
        )}
      />
      <FormTextField
        control={control}
        name={`connectors.${index}.maxPowerKw`}
        label={tr('form.connectors.maxPower')}
        helper={tr('form.connectors.maxPowerHelp', { max })}
        keyboardType="decimal-pad"
        suffix="kW"
        required
        testID={`connector-${index}-power`}
      />

      <Text variant="overline" color="textMuted">
        {tr('form.connectors.tariff')}
      </Text>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
        <FormTextField
          control={control}
          name={`connectors.${index}.currency`}
          label={tr('form.connectors.currency')}
          autoCapitalize="characters"
          maxLength={3}
          containerStyle={{ width: 96 }}
        />
        <FormTextField
          control={control}
          name={`connectors.${index}.pricePerKwh`}
          label={tr('form.connectors.pricePerKwh')}
          keyboardType="decimal-pad"
          suffix={`${currency}/kWh`}
          placeholder="18"
          required
          containerStyle={{ flex: 1 }}
          testID={`connector-${index}-price`}
        />
      </View>
      {showExtras ? (
        <View style={{ gap: t.spacing.md }}>
          <FormTextField
            control={control}
            name={`connectors.${index}.pricePerMinute`}
            label={tr('form.connectors.pricePerMinute')}
            helper={tr('fields.optional')}
            keyboardType="decimal-pad"
            suffix={`${currency}/min`}
          />
          <FormTextField
            control={control}
            name={`connectors.${index}.sessionFee`}
            label={tr('form.connectors.sessionFee')}
            helper={tr('fields.optional')}
            keyboardType="decimal-pad"
            suffix={currency}
          />
          <FormTextField
            control={control}
            name={`connectors.${index}.idleFeePerMinute`}
            label={tr('form.connectors.idleFee')}
            helper={tr('form.connectors.idleFeeHelp')}
            keyboardType="decimal-pad"
            suffix={`${currency}/min`}
          />
        </View>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          leftIcon="plus"
          title={tr('form.connectors.addFees')}
          onPress={() => setShowExtras(true)}
          style={{ alignSelf: 'flex-start' }}
        />
      )}

      {id ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' }}>
          <Text variant="caption" color="textMuted">
            {tr('form.connectors.liveStatus')}
          </Text>
          <Badge size="sm" label={enums.connectorStatus(status)} tone={CONNECTOR_STATUS_META[status].tone} icon={CONNECTOR_STATUS_META[status].icon} />
          <Text variant="caption" color="textSubtle" style={{ flexBasis: '100%' }}>
            {tr('form.connectors.liveStatusHelp')}
          </Text>
        </View>
      ) : (
        <Controller
          control={control}
          name={`connectors.${index}.status`}
          render={({ field: { value, onChange } }) => (
            <ChoiceChips<ConnectorStatus>
              label={tr('form.connectors.initialStatus')}
              value={value}
              onChange={onChange}
              options={EDITABLE_STATUSES.map((s) => ({ value: s, label: enums.connectorStatus(s), icon: CONNECTOR_STATUS_META[s].icon }))}
            />
          )}
        />
      )}
    </View>
  );
});
