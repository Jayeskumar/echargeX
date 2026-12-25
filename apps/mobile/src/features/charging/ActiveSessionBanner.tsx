import type { ChargingSession } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { GradientCard, Icon, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';

/** Live session strip (Home): station, kWh and running cost; tap opens the live charging screen. */
export function ActiveSessionBanner({ session }: { session: ChargingSession }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const reserved = session.status === 'RESERVED';
  const cost = formatMoneyMinor(session.cost.totalMinor, session.currency);
  const kwh = session.energyKwh.toFixed(2);
  const label = reserved
    ? tr('home.activeReservedA11y', { station: session.stationName })
    : tr('home.activeChargingA11y', { station: session.stationName, kwh, cost });
  return (
    <Animated.View entering={FadeInDown.duration(t.motion.slow)}>
      <GradientCard
        testID="active-session-banner"
        gradient={reserved ? 'warning' : 'success'}
        padding="lg"
        radius="xl"
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        accessibilityLabel={label}
        accessibilityHint={tr('home.activeHint')}
        onPress={() => router.push({ pathname: '/charge/session/[id]', params: { id: session.id } })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <PulseDot />
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="overline" color="onGradientMuted">
              {reserved ? tr('home.activeReserved') : tr('home.activeCharging')}
            </Text>
            <Text variant="title" color="onGradient" numberOfLines={1}>
              {session.stationName}
            </Text>
            {!reserved ? (
              <Text variant="captionStrong" color="onGradient" tabular>
                {tr('home.activeStats', { kwh, cost })}
              </Text>
            ) : null}
          </View>
          <Icon name="chevron-right" size={24} color="onGradient" />
        </View>
      </GradientCard>
    </Animated.View>
  );
}

function PulseDot() {
  const t = useTheme();
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (!reduced) s.value = withRepeat(withTiming(1.5, { duration: 1200 }), -1, false);
  }, [reduced, s]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: (1.5 - s.value) * 1.2 }));
  return (
    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: 36, height: 36, borderRadius: t.radii.pill, backgroundColor: t.colors.glass }, ring]} />
      <View style={{ width: 36, height: 36, borderRadius: t.radii.pill, backgroundColor: t.colors.glass, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="lightning-bolt" size={20} color="onGradient" />
      </View>
    </View>
  );
}
