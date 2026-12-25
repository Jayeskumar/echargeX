import { CONNECTOR_META, MIN_SESSION_BALANCE_MINOR, POWER_TYPE_META, type Connector, type Tariff } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import type { TFunction } from 'i18next';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useActiveSession, useStartSession, useStation, useWallet } from '@/api/hooks';
import { Banner, Button, Chip, EmptyState, ErrorState, Screen, Skeleton, Text } from '@/components/ui';
import { SelectTile } from '@/features/driver/kit/SelectTile';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { formatMoneyMinor } from '@/features/wallet/money';
import { TopUpSheet } from '@/features/wallet/TopUpSheet';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { useLocationStore } from '@/stores/location';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { formatCurrency, formatPower } from '@/utils/format';

import { availableConnectors, RESERVE_OPTIONS, reservationFeeMinor, sessionErrorKind } from './chargingLogic';

type Mode = 'now' | 'reserve';

export function tariffSummary(tariff: Tariff, tr: TFunction<'driver'>): string {
  const money = (n: number) => formatCurrency(n, tariff.currency);
  const parts = [tariff.pricePerKwh === 0 ? tr('charge.free') : tr('charge.perKwh', { price: money(tariff.pricePerKwh) })];
  if (tariff.pricePerMinute) parts.push(tr('charge.perMinute', { price: money(tariff.pricePerMinute) }));
  if (tariff.sessionFee) parts.push(tr('charge.sessionFee', { price: money(tariff.sessionFee) }));
  return parts.join(' · ');
}

/** Connector picker → start now / reserve → creates the session and opens the live screen. */
export default function StartChargingScreen() {
  const { stationId } = useLocalSearchParams<{ stationId: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const signedIn = useSessionStore(selectIsSignedIn);
  const from = useLocationStore((s) => s.effectiveCenter);
  const station = useStation(stationId, from);
  const wallet = useWallet();
  const active = useActiveSession();
  const start = useStartSession();
  const [pickedId, setConnectorId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('now');
  const [reserveMinutes, setReserveMinutes] = useState<number>(RESERVE_OPTIONS[1]);
  const [topUp, setTopUp] = useState<{ reason?: string; suggested?: number } | null>(null);

  const free = useMemo(() => availableConnectors(station.data?.connectors ?? []), [station.data]);
  // Default to the fastest free connector; fall back to it if the picked one was taken meanwhile.
  const selected: Connector | undefined = free.find((c) => c.id === pickedId) ?? free[0];
  const connectorId = selected?.id ?? null;

  const title = <Stack.Screen options={{ title: tr('charge.title') }} />;

  if (!signedIn) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {title}
        <SignInPrompt icon="ev-station" title={tr('charge.guestTitle')} message={tr('charge.guestMessage')} />
      </Screen>
    );
  }
  if (station.isPending) {
    return (
      <Screen edges={['bottom']}>
        {title}
        <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={tr('kit.loading')}>
          <Skeleton height={28} width="70%" />
          <Skeleton height={16} width="40%" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} height={72} radius={t.radii.lg} />
          ))}
        </View>
      </Screen>
    );
  }
  if (station.isError || !station.data) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {title}
        <ErrorState error={station.error} onRetry={() => station.refetch()} />
      </Screen>
    );
  }

  const s = station.data;
  const balance = wallet.data?.balanceMinor ?? 0;
  const currency = wallet.data?.currency ?? 'INR';
  const fee = mode === 'reserve' ? reservationFeeMinor(reserveMinutes) : 0;
  const lowBalance = !!wallet.data && balance < MIN_SESSION_BALANCE_MINOR + fee;
  const activeSession = active.data;

  const submit = () => {
    if (!selected) return;
    if (lowBalance) {
      haptics.warning();
      setTopUp({ reason: tr('charge.lowBalance', { amount: formatMoneyMinor(MIN_SESSION_BALANCE_MINOR + fee, currency) }), suggested: MIN_SESSION_BALANCE_MINOR + fee - balance });
      return;
    }
    haptics.medium();
    analytics.track('charging_start_requested', { station_id: s.id, connector_type: selected.type, mode, reserve_minutes: mode === 'reserve' ? reserveMinutes : 0 });
    start.mutate(
      { connectorId: selected.id, reserveMinutes: mode === 'reserve' ? reserveMinutes : 0 },
      {
        onSuccess: (session) => {
          haptics.success();
          analytics.track(mode === 'reserve' ? 'connector_reserved' : 'charging_started', { station_id: s.id, session_id: session.id });
          router.replace({ pathname: '/charge/session/[id]', params: { id: session.id } });
        },
        onError: (e) => {
          const kind = sessionErrorKind(e);
          logger.warn('charging', 'Start session failed', e);
          haptics.error();
          if (kind === 'insufficientFunds') {
            setTopUp({ reason: tr('charge.errors.insufficientFunds'), suggested: MIN_SESSION_BALANCE_MINOR + fee - balance });
          } else if (kind === 'connectorUnavailable') {
            toast.warning(tr('charge.errors.connectorUnavailable'));
            setConnectorId(null);
            station.refetch();
          } else {
            toast.error(getErrorMessage(e));
          }
        },
      },
    );
  };

  const footer = free.length && !activeSession ? (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="caption" color="textMuted">
          {wallet.data ? tr('charge.walletBalance', { amount: formatMoneyMinor(balance, currency) }) : ' '}
        </Text>
        {fee > 0 ? (
          <Text variant="captionStrong" tabular>
            {tr('charge.reserveFee', { amount: formatMoneyMinor(fee, currency) })}
          </Text>
        ) : null}
      </View>
      <Button
        testID="charge-submit"
        size="lg"
        leftIcon={mode === 'reserve' ? 'timer-outline' : 'lightning-bolt'}
        title={mode === 'reserve' ? tr('charge.reserveCta', { minutes: reserveMinutes }) : tr('charge.startCta')}
        loading={start.isPending}
        disabled={!selected}
        onPress={submit}
      />
    </View>
  ) : undefined;

  return (
    <Screen edges={['bottom']} footer={footer} refreshing={station.isRefetching} onRefresh={() => station.refetch()} testID="start-charging-screen">
      {title}
      <View style={{ gap: t.spacing.xxl }}>
        <Animated.View entering={FadeIn.duration(t.motion.normal)} style={{ gap: t.spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            {s.name}
          </Text>
          <Text variant="callout" color="textMuted">
            {tr('charge.operatedBy', { vendor: s.vendorName })} · {tr('charge.freeCount', { count: free.length, total: s.connectors.length })}
          </Text>
        </Animated.View>

        {activeSession ? (
          <Banner
            tone="info"
            icon="lightning-bolt-circle"
            title={tr('charge.activeTitle')}
            message={tr('charge.activeMessage', { station: activeSession.stationName })}
            actionLabel={tr('charge.viewActive')}
            onAction={() => router.replace({ pathname: '/charge/session/[id]', params: { id: activeSession.id } })}
          />
        ) : null}

        {lowBalance && !activeSession ? (
          <Banner
            tone="warning"
            icon="wallet-outline"
            message={tr('charge.lowBalance', { amount: formatMoneyMinor(MIN_SESSION_BALANCE_MINOR + fee, currency) })}
            actionLabel={tr('wallet.topUp.cta')}
            onAction={() => setTopUp({ suggested: MIN_SESSION_BALANCE_MINOR + fee - balance })}
          />
        ) : null}

        {free.length === 0 ? (
          <EmptyState
            icon="ev-plug-type2"
            title={tr('charge.noneFreeTitle')}
            message={tr('charge.noneFreeMessage')}
            actionLabel={tr('charge.refresh')}
            onAction={() => station.refetch()}
          />
        ) : (
          <>
            <View style={{ gap: t.spacing.sm }}>
              <Text variant="overline" color="textMuted">
                {tr('charge.chooseConnector')}
              </Text>
              <View accessibilityRole="radiogroup" style={{ gap: t.spacing.sm }}>
                {free.map((c, i) => (
                  <Animated.View key={c.id} entering={FadeInDown.delay(i * 50).duration(t.motion.normal)} layout={LinearTransition}>
                    <SelectTile
                      testID={`connector-${c.id}`}
                      icon={CONNECTOR_META[c.type].icon}
                      title={`${CONNECTOR_META[c.type].short ?? CONNECTOR_META[c.type].label} · ${formatPower(c.maxPowerKw)}`}
                      subtitle={`${POWER_TYPE_META[c.powerType].short} · ${tariffSummary(c.tariff, tr)}`}
                      selected={c.id === connectorId}
                      onPress={() => {
                        haptics.selection();
                        setConnectorId(c.id);
                      }}
                    />
                  </Animated.View>
                ))}
              </View>
            </View>

            <View style={{ gap: t.spacing.sm }}>
              <Text variant="overline" color="textMuted">
                {tr('charge.when')}
              </Text>
              <View accessibilityRole="radiogroup" style={{ gap: t.spacing.sm }}>
                <SelectTile
                  testID="mode-now"
                  icon="lightning-bolt"
                  title={tr('charge.startNow')}
                  subtitle={tr('charge.startNowHint')}
                  selected={mode === 'now'}
                  onPress={() => {
                    haptics.selection();
                    setMode('now');
                  }}
                />
                <SelectTile
                  testID="mode-reserve"
                  icon="timer-outline"
                  title={tr('charge.reserve')}
                  subtitle={tr('charge.reserveHint')}
                  value={mode === 'reserve' ? formatMoneyMinor(fee, currency) : undefined}
                  selected={mode === 'reserve'}
                  onPress={() => {
                    haptics.selection();
                    setMode('reserve');
                  }}
                />
              </View>
              {mode === 'reserve' ? (
                <Animated.View entering={FadeInDown.duration(t.motion.normal)} style={{ gap: t.spacing.sm }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
                    {RESERVE_OPTIONS.map((m) => (
                      <Chip
                        key={m}
                        testID={`reserve-${m}`}
                        label={tr('charge.reserveOption', { minutes: m, fee: formatMoneyMinor(reservationFeeMinor(m), currency) })}
                        selected={reserveMinutes === m}
                        onPress={() => {
                          haptics.selection();
                          setReserveMinutes(m);
                        }}
                      />
                    ))}
                  </View>
                  <Text variant="caption" color="textMuted">
                    {tr('charge.reserveNote')}
                  </Text>
                </Animated.View>
              ) : null}
            </View>

            {selected ? (
              <View style={{ padding: t.spacing.lg, borderRadius: t.radii.lg, backgroundColor: t.colors.surfaceAlt, gap: t.spacing.xs }}>
                <Text variant="captionStrong">{tr('charge.howItWorks')}</Text>
                <Text variant="caption" color="textMuted">
                  {tr('charge.howItWorksBody', { min: formatMoneyMinor(MIN_SESSION_BALANCE_MINOR, currency) })}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>
      <TopUpSheet visible={!!topUp} onClose={() => setTopUp(null)} reason={topUp?.reason} suggestedMinor={topUp?.suggested} />
    </Screen>
  );
}
