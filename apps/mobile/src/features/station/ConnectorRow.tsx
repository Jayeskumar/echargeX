import { CONNECTOR_META, CONNECTOR_STATUS_META, POWER_TYPE_META, type Connector } from '@echargex/shared';
import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, StatusDot, Text, useStatusColor } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';
import { formatCurrency, formatPower, formatRelativeTime } from '@/utils/format';

import { TariffBreakdown } from './TariffBreakdown';

/** One EVSE/connector: type, power, live status ("updated 5 min ago") and its tariff. */
export const ConnectorRow = memo(function ConnectorRow({ connector }: { connector: Connector }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const enums = useEnumLabels();
  const meta = CONNECTOR_META[connector.type];
  const statusMeta = CONNECTOR_STATUS_META[connector.status];
  const statusLabel = enums.connectorStatus(connector.status);
  const statusColor = useStatusColor(connector.status);
  const updated = formatRelativeTime(connector.lastStatusAt);
  const power = formatPower(connector.maxPowerKw);
  const price =
    connector.tariff.pricePerKwh === 0
      ? tr('connector.free')
      : tr('connector.perKwh', { price: formatCurrency(connector.tariff.pricePerKwh, connector.tariff.currency) });

  return (
    <View style={{ gap: t.spacing.sm, paddingVertical: t.spacing.md }}>
      <View
        accessible
        accessibilityLabel={tr('connector.a11y', {
          type: meta.label,
          powerType: POWER_TYPE_META[connector.powerType].label,
          power,
          status: statusLabel,
          time: updated,
          price,
        })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: t.radii.md,
            backgroundColor: t.colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={meta.icon} size={26} color={statusColor} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' }}>
            <Text variant="bodyStrong">{meta.short ?? meta.label}</Text>
            <Text variant="caption" color="textMuted">
              {POWER_TYPE_META[connector.powerType].short} · {power}
            </Text>
          </View>
          <Text variant="caption" color="textSubtle" numberOfLines={1}>
            {tr('details.evseId', { id: connector.evseId })}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.xs + 1,
              borderRadius: t.radii.pill,
              paddingHorizontal: t.spacing.sm,
              paddingVertical: 3,
              backgroundColor: t.colors.toneBg[statusMeta.tone],
            }}
          >
            <StatusDot status={connector.status} size={8} />
            <Text variant="captionStrong" color={t.colors.toneFg[statusMeta.tone]}>
              {statusLabel}
            </Text>
          </View>
          {updated ? (
            <Text variant="caption" color="textSubtle">
              {tr('connector.updated', { time: updated })}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ marginLeft: 44 + t.spacing.md, padding: t.spacing.sm, borderRadius: t.radii.sm, backgroundColor: t.colors.surfaceAlt }}>
        <TariffBreakdown tariff={connector.tariff} />
      </View>
    </View>
  );
});
