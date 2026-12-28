import { CONNECTOR_META, CONNECTOR_STATUS_META, type Connector, type ConnectorStatus } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Card, Icon, StatusDot, Text, useStatusColor } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';
import { formatCurrency, formatRelativeTime } from '@/utils/format';

import { connectorTitle } from '../format';

export const BOARD_STATUSES: ConnectorStatus[] = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'OUT_OF_SERVICE'];

function StatusButton({ status, selected, busy, onPress, connectorName }: { status: ConnectorStatus; selected: boolean; busy: boolean; onPress: () => void; connectorName: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const meta = CONNECTOR_STATUS_META[status];
  const label = enums.connectorStatus(status);
  const color = useStatusColor(status);
  const tone = meta.tone;
  return (
    <Pressable
      testID={`status-${status}`}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, busy }}
      accessibilityLabel={tr('manage.setStatusA11y', { status: label, connector: connectorName })}
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.sm,
        paddingHorizontal: t.spacing.md,
        borderRadius: t.radii.md,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? color : t.colors.border,
        backgroundColor: selected ? t.colors.toneBg[tone] : t.colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {busy && selected ? <ActivityIndicator size="small" color={color} /> : <Icon name={meta.icon} size={22} color={selected ? t.colors.toneFg[tone] : color} />}
      <Text variant="bodyStrong" color={selected ? t.colors.toneFg[tone] : 'text'} style={{ flex: 1 }} numberOfLines={2}>
        {label}
      </Text>
      {selected ? <Icon name="check" size={18} color={t.colors.toneFg[tone]} /> : null}
    </Pressable>
  );
}

export const ConnectorStatusCard = React.memo(function ConnectorStatusCard({
  connector,
  index,
  busy,
  onChange,
}: {
  connector: Connector;
  index: number;
  busy: boolean;
  onChange: (connector: Connector, status: ConnectorStatus) => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const meta = CONNECTOR_META[connector.type];
  const name = `#${index + 1} ${connectorTitle(connector)}`;
  return (
    <Card testID={`connector-card-${connector.id}`}>
      <View style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ width: 44, height: 44, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={meta.icon} size={26} color="text" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{name}</Text>
            <Text variant="caption" color="textMuted" selectable>
              {connector.evseId} · {formatCurrency(connector.tariff.pricePerKwh, connector.tariff.currency)}/kWh
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <StatusDot status={connector.status} />
              <Text variant="captionStrong">{enums.connectorStatus(connector.status)}</Text>
            </View>
            <Text variant="caption" color="textSubtle">
              {tr('manage.updated', { when: formatRelativeTime(connector.lastStatusAt) })}
            </Text>
          </View>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel={tr('manage.statusGroupA11y', { connector: name })} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {BOARD_STATUSES.map((s) => (
            <StatusButton
              key={s}
              status={s}
              selected={connector.status === s}
              busy={busy}
              connectorName={name}
              onPress={() => {
                if (connector.status !== s) onChange(connector, s);
              }}
            />
          ))}
        </View>
      </View>
    </Card>
  );
});
