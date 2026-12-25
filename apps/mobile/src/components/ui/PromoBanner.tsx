import { Image, type ImageSource } from 'expo-image';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { GradientName, GradientStops } from '@/theme/tokens';

import { GradientCard } from './GradientCard';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface PromoBannerProps {
  title: string;
  message?: string;
  eyebrow?: string;
  /** CTA pill text; the whole banner is pressable when `onPress` is set. */
  ctaLabel?: string;
  onPress?: () => void;
  icon?: IconName | string;
  /** Optional illustration on the right (transparent PNG works best). */
  image?: ImageSource | number;
  gradient?: GradientName | GradientStops;
  onDismiss?: () => void;
  /** Accessible label for the dismiss button (default common:actions.close). */
  dismissLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Gradient marketing banner (rewards, offers, partner promos). Copy must come from i18n/CMS. */
export function PromoBanner({ title, message, eyebrow, ctaLabel, onPress, icon, image, gradient = 'promo', onDismiss, dismissLabel, style, testID }: PromoBannerProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('common');
  return (
    <GradientCard
      gradient={gradient}
      padding="lg"
      radius="xl"
      onPress={onPress}
      accessibilityLabel={[eyebrow, title, message, ctaLabel].filter(Boolean).join('. ')}
      style={style}
      testID={testID}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        {icon && !image ? (
          <View style={{ width: t.layout.comfortableTouchTarget, height: t.layout.comfortableTouchTarget, borderRadius: t.radii.lg, backgroundColor: t.colors.glass, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={26} color="onGradient" />
          </View>
        ) : null}
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          {eyebrow ? (
            <Text variant="overline" color="onGradientMuted">
              {eyebrow}
            </Text>
          ) : null}
          <Text variant="title" color="onGradient">
            {title}
          </Text>
          {message ? (
            <Text variant="caption" color="onGradientMuted">
              {message}
            </Text>
          ) : null}
          {ctaLabel ? (
            <View style={{ alignSelf: 'flex-start', marginTop: t.spacing.sm, flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs + 2, borderRadius: t.radii.pill, backgroundColor: t.colors.glass }}>
              <Text variant="label" color="onGradient">
                {ctaLabel}
              </Text>
              <Icon name="arrow-right" size={16} color="onGradient" />
            </View>
          ) : null}
        </View>
        {image ? <Image source={image} style={{ width: 96, height: 72 }} contentFit="contain" accessible={false} accessibilityIgnoresInvertColors /> : null}
        {onDismiss ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dismissLabel ?? tr('actions.close')}
            onPress={onDismiss}
            hitSlop={12}
            style={{ alignSelf: 'flex-start', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.glass, marginTop: -t.spacing.xs, marginRight: -t.spacing.xs }}
            testID={testID ? `${testID}-dismiss` : undefined}
          >
            <Icon name="close" size={18} color="onGradient" />
          </Pressable>
        ) : null}
      </View>
    </GradientCard>
  );
}
