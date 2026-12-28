import type { ServiceBooking } from '@echargex/shared';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useBookings } from '@/api/hooks';
import { Button, Card, Icon, IconButton, Text, useReducedMotion } from '@/components/ui';
import { RateServiceSheet } from '@/features/services/RateServiceSheet';
import { pickBookingToRate } from '@/features/services/reviewLogic';
import { useTheme } from '@/theme';

/**
 * Subtle Home card: "How was <service>? Rate it" for the signed-in driver's latest completed,
 * unreviewed booking (last 30 days). Hidden for the session once rated or dismissed.
 */
export function RateServicePrompt({ style }: { style?: React.ComponentProps<typeof View>['style'] }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const reduceMotion = useReducedMotion();
  const bookings = useBookings();
  // Once dismissed or rated, the card stays away for this app session (one nudge is enough).
  const [hidden, setHidden] = useState(false);
  const [rating, setRating] = useState<ServiceBooking | null>(null);
  const [nowMs] = useState(() => Date.now());
  const firstPage = bookings.data?.pages[0]?.items;
  const target = useMemo(
    () => (firstPage ? pickBookingToRate(firstPage, nowMs) : undefined),
    [firstPage, nowMs],
  );

  return (
    <>
      {target && !hidden ? (
        <Animated.View
          key={target.id}
          entering={reduceMotion ? undefined : FadeIn.duration(t.motion.normal)}
          exiting={reduceMotion ? undefined : FadeOut.duration(t.motion.fast)}
          style={style}
        >
          <Card padding="md" testID="home-rate-prompt">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <View
                style={{
                  width: t.layout.minTouchTarget,
                  height: t.layout.minTouchTarget,
                  borderRadius: t.radii.pill,
                  backgroundColor: t.colors.toneBg.warning,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="star-outline" size={22} color={t.colors.toneFg.warning} />
              </View>
              <View style={{ flex: 1, gap: t.spacing.xxs }}>
                <Text variant="bodyStrong" numberOfLines={2}>
                  {tr('ratePrompt.title', { service: target.serviceTitle })}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={2}>
                  {tr('ratePrompt.message', { vendor: target.vendorName })}
                </Text>
              </View>
              <Button
                testID="home-rate-prompt-action"
                size="sm"
                variant="tonal"
                title={tr('ratePrompt.action')}
                accessibilityLabel={tr('bookingDetails.rateA11y', { title: target.serviceTitle })}
                onPress={() => setRating(target)}
              />
              <IconButton
                testID="home-rate-prompt-dismiss"
                icon="close"
                size={18}
                color={t.colors.textMuted}
                accessibilityLabel={tr('ratePrompt.dismiss')}
                onPress={() => setHidden(true)}
              />
            </View>
          </Card>
        </Animated.View>
      ) : null}
      <RateServiceSheet booking={rating} onClose={() => setRating(null)} onRated={() => setHidden(true)} />
    </>
  );
}
