import type { Tariff } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatCurrency } from '@/utils/format';

/** Itemised tariff: energy, time, session and idle fees (only the components that apply). */
export function TariffBreakdown({ tariff }: { tariff: Tariff }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const money = (n: number) => formatCurrency(n, tariff.currency);
  const rows: { key: string; label: string; value: string }[] = [
    {
      key: 'energy',
      label: tr('tariff.energy'),
      value: tariff.pricePerKwh === 0 ? tr('connector.free') : tr('tariff.perKwh', { price: money(tariff.pricePerKwh) }),
    },
  ];
  if (tariff.pricePerMinute) rows.push({ key: 'time', label: tr('tariff.time'), value: tr('tariff.perMinute', { price: money(tariff.pricePerMinute) }) });
  if (tariff.sessionFee) rows.push({ key: 'session', label: tr('tariff.sessionFee'), value: tr('tariff.perSession', { price: money(tariff.sessionFee) }) });
  if (tariff.idleFeePerMinute)
    rows.push({ key: 'idle', label: tr('tariff.idleFee'), value: tr('tariff.idlePerMinute', { price: money(tariff.idleFeePerMinute) }) });

  return (
    <View style={{ gap: t.spacing.xxs }}>
      {rows.map((r) => (
        <View
          key={r.key}
          accessible
          accessibilityLabel={`${r.label}: ${r.value}`}
          style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.md }}
        >
          <Text variant="caption" color="textMuted">
            {r.label}
          </Text>
          <Text variant="captionStrong" tabular style={{ flexShrink: 1, textAlign: 'right' }}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
