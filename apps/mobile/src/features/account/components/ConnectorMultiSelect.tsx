import { CONNECTOR_META, CONNECTOR_TYPES, isDcConnector, type ConnectorType } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { toggleConnector } from '../vehicleForm';

const GROUPS: { key: 'dc' | 'ac'; types: ConnectorType[] }[] = [
  { key: 'dc', types: CONNECTOR_TYPES.filter((c) => isDcConnector(c)) },
  { key: 'ac', types: CONNECTOR_TYPES.filter((c) => !isDcConnector(c)) },
];

/** Connector type multi-select (chips with plug icons), grouped into DC fast and AC. */
export function ConnectorMultiSelect({
  value,
  onChange,
  error,
  disabled,
}: {
  value: ConnectorType[];
  onChange: (next: ConnectorType[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  return (
    <View style={{ gap: t.spacing.md }} accessibilityLabel={tr('vehicleForm.connectors')}>
      {GROUPS.map((g) => (
        <View key={g.key} style={{ gap: t.spacing.sm }}>
          <Text variant="captionStrong" color="textMuted">
            {tr(`vehicleForm.connectorGroups.${g.key}`)}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            {g.types.map((c) => (
              <Chip
                key={c}
                testID={`connector-${c}`}
                label={CONNECTOR_META[c].short ?? CONNECTOR_META[c].label}
                icon={CONNECTOR_META[c].icon}
                selected={value.includes(c)}
                disabled={disabled}
                onPress={() => onChange(toggleConnector(value, c))}
              />
            ))}
          </View>
        </View>
      ))}
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
