import type { ChargingSession } from '@echargex/shared';
import { format } from 'date-fns';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/api/hooks';
import { Badge, Button, Card, Divider, ErrorState, Icon, Screen, Skeleton, Text } from '@/components/ui';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { formatMoneyMinor } from '@/features/wallet/money';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';
import { formatPower } from '@/utils/format';

import { averagePowerKw, rewardPointsFor } from './chargingLogic';
import { CostBreakdownCard } from './CostBreakdownCard';

/** Session receipt: outcome, energy & time, itemised cost incl. GST, wallet payment and a rate-the-station CTA. */
export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const signedIn = useSessionStore(selectIsSignedIn);
  const query = useSession(id);
  const header = <Stack.Screen options={{ title: tr('receipt.title'), headerBackVisible: false, gestureEnabled: false }} />;

  if (!signedIn) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        <SignInPrompt icon="receipt-text-outline" title={tr('charge.guestTitle')} message={tr('charge.guestMessage')} />
      </Screen>
    );
  }
  if (query.isPending) {
    return (
      <Screen edges={['bottom']}>
        {header}
        <View style={{ alignItems: 'center', gap: t.spacing.md }} accessible accessibilityLabel={tr('kit.loading')}>
          <Skeleton width={88} height={88} radius={44} />
          <Skeleton width="60%" height={24} />
          <Skeleton height={180} radius={t.radii.lg} />
        </View>
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </Screen>
    );
  }
  const s = query.data;
  return (
    <Screen
      edges={['bottom']}
      testID="receipt-screen"
      footer={
        <View style={{ gap: t.spacing.sm }}>
          {s.status === 'COMPLETED' ? (
            <Button
              testID="receipt-rate"
              title={tr('receipt.rate')}
              leftIcon="star-outline"
              size="lg"
              onPress={() => router.push({ pathname: '/station/[id]/review', params: { id: s.stationId } })}
            />
          ) : null}
          <Button testID="receipt-done" title={tr('receipt.done')} variant={s.status === 'COMPLETED' ? 'ghost' : 'primary'} size="lg" onPress={() => router.dismissTo('/home')} />
        </View>
      }
    >
      <ReceiptBody session={s} />
    </Screen>
  );
}

export function ReceiptBody({ session: s }: { session: ChargingSession }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const completed = s.status === 'COMPLETED';
  const icon = completed ? 'check-circle' : s.status === 'CANCELLED' ? 'close-circle-outline' : 'alert-circle-outline';
  const tone = completed ? t.colors.success : s.status === 'CANCELLED' ? t.colors.warning : t.colors.danger;
  const when = s.endedAt ?? s.updatedAt;
  const points = completed ? rewardPointsFor(s.cost.totalMinor) : 0;
  return (
    <View style={{ gap: t.spacing.xl }}>
      <View style={{ alignItems: 'center', gap: t.spacing.sm }}>
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <Icon name={icon} size={88} color={tone} />
        </Animated.View>
        <Text variant="h1" align="center" accessibilityRole="header">
          {tr(`receipt.status.${s.status}`)}
        </Text>
        <Text variant="callout" color="textMuted" align="center">
          {s.stationName} · {safeFormat(when)}
        </Text>
        <Text variant="display" tabular testID="receipt-total">
          {formatMoneyMinor(s.cost.totalMinor, s.currency)}
        </Text>
        <Badge
          tone={s.paymentStatus === 'PAID' ? 'success' : s.paymentStatus === 'REFUNDED' ? 'info' : 'neutral'}
          icon="wallet-outline"
          label={tr(`receipt.payment.${s.paymentStatus}`)}
        />
      </View>

      {completed ? (
        <Animated.View entering={FadeInDown.delay(80).duration(t.motion.slow)} style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          <Metric label={tr('receipt.energy')} value={`${s.energyKwh.toFixed(2)} kWh`} />
          <Metric label={tr('receipt.duration')} value={tr('receipt.minutes', { count: Math.round(s.durationMinutes) })} />
          <Metric label={tr('receipt.avgPower')} value={formatPower(averagePowerKw(s.energyKwh, s.durationMinutes, s.maxPowerKw))} />
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(140).duration(t.motion.slow)}>
        <CostBreakdownCard cost={s.cost} currency={s.currency} title={tr('receipt.breakdown')} />
      </Animated.View>

      <Card padding="lg">
        <View style={{ gap: t.spacing.md }}>
          <InfoRow icon="ev-station" label={tr('receipt.operator')} value={s.vendorName} />
          <Divider />
          <InfoRow icon="ev-plug-type2" label={tr('receipt.connector')} value={`${s.connectorType} · ${formatPower(s.maxPowerKw)}`} />
          <Divider />
          <InfoRow icon="pound" label={tr('receipt.reference')} value={s.id.slice(0, 8).toUpperCase()} />
          {typeof s.socGainedPct === 'number' ? (
            <>
              <Divider />
              <InfoRow icon="battery-charging-60" label={tr('receipt.battery')} value={`+${Math.round(s.socGainedPct)}%`} />
            </>
          ) : null}
          {points > 0 ? (
            <>
              <Divider />
              <InfoRow icon="star-four-points" label={tr('receipt.points')} value={`+${points}`} />
            </>
          ) : null}
        </View>
      </Card>
    </View>
  );
}

function safeFormat(iso: string): string {
  try {
    return format(new Date(iso), 'd MMM, h:mm a');
  } catch {
    return '';
  }
}

function Metric({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flex: 1, padding: t.spacing.md, borderRadius: t.radii.lg, backgroundColor: t.colors.surfaceAlt, gap: t.spacing.xxs, alignItems: 'center' }}
    >
      <Text variant="title" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
      <Icon name={icon} size={20} color="textMuted" />
      <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="bodyStrong" style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}
