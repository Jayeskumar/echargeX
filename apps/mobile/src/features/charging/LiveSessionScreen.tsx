import type { ChargingSession } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useBeginSession, useCancelSession, useSession, useStopSession } from '@/api/hooks';
import { Badge, Button, ErrorState, Icon, MoneyText, ProgressRing, Screen, Skeleton, StatTile, Text } from '@/components/ui';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { formatMoneyMinor } from '@/features/wallet/money';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { formatPower } from '@/utils/format';

import { averagePowerKw, formatClock, isLiveSession, secondsBetween, sessionProgress } from './chargingLogic';
import { CostBreakdownCard } from './CostBreakdownCard';

/** 1 s ticker for clocks/countdowns between server polls. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Live charging: animated ring, kWh, elapsed time, power and running cost; reservation countdown before that. */
export default function LiveSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const signedIn = useSessionStore(selectIsSignedIn);
  const batteryKwh = useSessionStore((s) => s.user?.vehicles.find((v) => v.isPrimary)?.batteryKwh);
  const query = useSession(id);
  const session = query.data;
  const now = useNow(isLiveSession(session));

  // Stopped/cancelled here or elsewhere (another device, reservation expired) → receipt, exactly once.
  const navigated = useRef(false);
  useEffect(() => {
    if (!session || isLiveSession(session) || navigated.current) return;
    navigated.current = true;
    router.replace({ pathname: '/charge/receipt/[id]', params: { id: session.id } });
  }, [session]);

  const header = <Stack.Screen options={{ title: session?.status === 'RESERVED' ? tr('live.reservedTitle') : tr('live.title'), gestureEnabled: true }} />;

  if (!signedIn) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        <SignInPrompt icon="ev-station" title={tr('charge.guestTitle')} message={tr('charge.guestMessage')} />
      </Screen>
    );
  }
  if (query.isPending) {
    return (
      <Screen edges={['bottom']}>
        {header}
        <View style={{ alignItems: 'center', gap: t.spacing.lg, paddingTop: t.spacing.xxl }} accessible accessibilityLabel={tr('kit.loading')}>
          <Skeleton width={240} height={240} radius={120} />
          <Skeleton width="60%" height={20} />
          <Skeleton height={88} radius={t.radii.lg} />
        </View>
      </Screen>
    );
  }
  if (query.isError || !session) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </Screen>
    );
  }
  return (
    <>
      {header}
      {session.status === 'RESERVED' ? (
        <ReservedView session={session} now={now} />
      ) : (
        <ChargingView session={session} now={now} batteryKwh={batteryKwh} refreshing={query.isRefetching} onRefresh={() => query.refetch()} />
      )}
    </>
  );
}

function ChargingView({ session, now, batteryKwh, refreshing, onRefresh }: { session: ChargingSession; now: number; batteryKwh?: number; refreshing: boolean; onRefresh: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const stop = useStopSession();
  const elapsed = Math.max(secondsBetween(session.startedAt, now), Math.round(session.durationMinutes * 60));
  const progress = sessionProgress(session, batteryKwh);
  const avgKw = averagePowerKw(session.energyKwh, session.durationMinutes, session.maxPowerKw);
  const cost = formatMoneyMinor(session.cost.totalMinor, session.currency);

  const confirmStop = () => {
    haptics.warning();
    Alert.alert(tr('live.stopTitle'), tr('live.stopMessage', { cost }), [
      { text: tr('live.keepCharging'), style: 'cancel' },
      {
        text: tr('live.stop'),
        style: 'destructive',
        onPress: () =>
          stop.mutate(session.id, {
            onSuccess: (done) => {
              haptics.success();
              // The session cache is now COMPLETED → the screen-level effect opens the receipt.
              analytics.track('charging_stopped', { session_id: done.id, energy_kwh: done.energyKwh, total_minor: done.cost.totalMinor });
            },
            onError: (e) => {
              haptics.error();
              logger.error('charging', 'Stop session failed', e);
              toast.error(getErrorMessage(e));
            },
          }),
      },
    ]);
  };

  return (
    <Screen
      edges={['bottom']}
      refreshing={refreshing}
      onRefresh={onRefresh}
      testID="live-session-screen"
      footer={<Button testID="live-stop" title={tr('live.stop')} variant="danger" size="lg" leftIcon="stop-circle-outline" loading={stop.isPending} onPress={confirmStop} />}
    >
      <View style={{ alignItems: 'center', gap: t.spacing.xl }}>
        <Animated.View entering={FadeIn.duration(t.motion.slow)} style={{ alignItems: 'center', gap: t.spacing.xs }}>
          <Badge tone="success" icon="lightning-bolt" label={tr('live.charging')} />
          <Text variant="h3" align="center" numberOfLines={2}>
            {session.stationName}
          </Text>
          <Text variant="caption" color="textMuted" align="center">
            {session.vendorName} · {session.connectorType} · {session.evseId}
          </Text>
        </Animated.View>

        <Animated.View entering={ZoomIn.duration(t.motion.slow)}>
          <ProgressRing
            progress={progress}
            size={240}
            strokeWidth={16}
            gradient="brand"
            testID="live-ring"
            accessibilityLabel={tr('live.ringA11y', { kwh: session.energyKwh.toFixed(2), cost, time: formatClock(elapsed) })}
          >
            <Icon name="lightning-bolt" size={28} color="primary" />
            <Text variant="hero" tabular testID="live-kwh">
              {session.energyKwh.toFixed(2)}
            </Text>
            <Text variant="captionStrong" color="textMuted">
              {tr('live.kwhDelivered')}
            </Text>
            {typeof session.socGainedPct === 'number' ? (
              <Text variant="caption" color="primary" style={{ marginTop: t.spacing.xxs }}>
                {tr('live.socGained', { pct: Math.round(session.socGainedPct) })}
              </Text>
            ) : null}
          </ProgressRing>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(t.motion.slow)} style={{ flexDirection: 'row', gap: t.spacing.sm, alignSelf: 'stretch' }}>
          <StatTile style={{ flex: 1 }} icon="timer-outline" tone="info" label={tr('live.time')} value={formatClock(elapsed)} testID="live-time" />
          <StatTile style={{ flex: 1 }} icon="flash-outline" tone="brand" label={tr('live.power')} value={formatPower(avgKw || session.maxPowerKw)} />
          <StatTile
            style={{ flex: 1 }}
            icon="cash-multiple"
            tone="warning"
            label={tr('live.cost')}
            value={<MoneyText variant="title" amountMinor={session.cost.totalMinor} currency={session.currency} />}
            accessibilityLabel={`${tr('live.cost')}, ${cost}`}
            testID="live-cost"
          />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(160).duration(t.motion.slow)} style={{ alignSelf: 'stretch' }}>
          <CostBreakdownCard cost={session.cost} currency={session.currency} title={tr('live.breakdown')} live />
        </Animated.View>
        <Text variant="caption" color="textMuted" align="center">
          {tr('live.paidOnStop')}
        </Text>
      </View>
    </Screen>
  );
}

function ReservedView({ session, now }: { session: ChargingSession; now: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const begin = useBeginSession();
  const cancel = useCancelSession();
  const totalSec = Math.max(1, session.reservedMinutes * 60);
  const until = session.reservedUntil ? Date.parse(session.reservedUntil) : now;
  const leftSec = Math.max(0, Math.floor((until - now) / 1000));
  const fee = formatMoneyMinor(session.cost.reservationFeeMinor, session.currency);

  const onBegin = () => {
    haptics.medium();
    begin.mutate(session.id, {
      onSuccess: () => {
        haptics.success();
        analytics.track('charging_started', { session_id: session.id, from_reservation: true });
      },
      onError: (e) => {
        haptics.error();
        logger.warn('charging', 'Begin session failed', e);
        toast.error(getErrorMessage(e));
      },
    });
  };
  const onCancel = () => {
    Alert.alert(tr('live.cancelTitle'), tr('live.cancelMessage', { fee }), [
      { text: tr('live.keepReservation'), style: 'cancel' },
      {
        text: tr('live.cancelReservation'),
        style: 'destructive',
        onPress: () =>
          cancel.mutate(session.id, {
            onSuccess: (s) => {
              haptics.success();
              analytics.track('reservation_cancelled', { session_id: s.id });
            },
            onError: (e) => {
              haptics.error();
              toast.error(getErrorMessage(e));
            },
          }),
      },
    ]);
  };

  return (
    <Screen
      edges={['bottom']}
      testID="reserved-session-screen"
      footer={
        <View style={{ gap: t.spacing.sm }}>
          <Button testID="live-begin" title={tr('live.startCharging')} size="lg" leftIcon="lightning-bolt" loading={begin.isPending} onPress={onBegin} />
          <Button testID="live-cancel" title={tr('live.cancelReservation')} variant="ghost" loading={cancel.isPending} onPress={onCancel} />
        </View>
      }
    >
      <View style={{ alignItems: 'center', gap: t.spacing.xl }}>
        <Animated.View entering={FadeIn.duration(t.motion.slow)} style={{ alignItems: 'center', gap: t.spacing.xs }}>
          <Badge tone="warning" icon="timer-sand" label={tr('live.reserved')} />
          <Text variant="h3" align="center">
            {session.stationName}
          </Text>
          <Text variant="caption" color="textMuted" align="center">
            {session.connectorType} · {formatPower(session.maxPowerKw)} · {session.evseId}
          </Text>
        </Animated.View>
        <ProgressRing progress={leftSec / totalSec} size={240} strokeWidth={16} gradient="warning" accessibilityLabel={tr('live.heldA11y', { time: formatClock(leftSec) })}>
          <Text variant="hero" tabular testID="reserve-countdown">
            {formatClock(leftSec)}
          </Text>
          <Text variant="captionStrong" color="textMuted">
            {tr('live.heldFor')}
          </Text>
        </ProgressRing>
        <View style={{ alignSelf: 'stretch', padding: t.spacing.lg, borderRadius: t.radii.lg, backgroundColor: t.colors.surfaceAlt, gap: t.spacing.xs }}>
          <Text variant="bodyStrong">{tr('live.reservedHeadline')}</Text>
          <Text variant="callout" color="textMuted">
            {tr('live.reservedBody', { fee })}
          </Text>
        </View>
      </View>
    </Screen>
  );
}
