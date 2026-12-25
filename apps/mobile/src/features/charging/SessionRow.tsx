import type { ChargingSession, SessionStatus } from '@echargex/shared';
import { format } from 'date-fns';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Icon, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

export const SESSION_TONE: Record<SessionStatus, Tone> = { RESERVED: 'warning', CHARGING: 'success', COMPLETED: 'neutral', CANCELLED: 'warning', FAILED: 'danger' };

/** Charging history row → live screen (when active) or receipt. */
export const SessionRow = memo(function SessionRow({ session, onPress }: { session: ChargingSession; onPress: (s: ChargingSession) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const when = format(new Date(session.startedAt ?? session.createdAt), 'd MMM, h:mm a');
  const total = formatMoneyMinor(session.cost.totalMinor, session.currency);
  const status = tr(`receipt.statusShort.${session.status}`);
  return (
    <Pressable
      testID={`session-row-${session.id}`}
      accessibilityRole="button"
      accessibilityLabel={tr('activity.sessionA11y', { station: session.stationName, when, kwh: session.energyKwh.toFixed(2), total, status })}
      onPress={() => onPress(session)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.md,
        padding: t.spacing.md,
        borderRadius: t.radii.lg,
        borderWidth: 1,
        borderColor: t.colors.border,
        backgroundColor: pressed ? t.colors.surfaceAlt : t.colors.surface,
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: t.radii.md, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="ev-station" size={24} color={t.colors.toneFg.brand} />
      </View>
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {session.stationName}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {when} · {session.energyKwh.toFixed(2)} kWh · {session.connectorType}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: t.spacing.xxs }}>
        <Text variant="bodyStrong" tabular>
          {total}
        </Text>
        <Badge size="sm" tone={SESSION_TONE[session.status]} label={status} />
      </View>
    </Pressable>
  );
});
