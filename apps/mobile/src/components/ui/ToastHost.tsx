import React, { useEffect, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/stores/toast';
import { useTheme } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

const ICONS = { success: 'check-circle', danger: 'alert-circle', info: 'information', warning: 'alert' } as const;

/** Mount once near the root. Shows messages from the toast store. */
export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!current) return;
    Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => hide());
    }, current.durationMs);
    return () => clearTimeout(timer);
  }, [current, anim, hide]);

  if (!current) return null;
  const toneColor = {
    success: t.colors.status.available,
    danger: t.colors.danger,
    info: t.colors.info,
    warning: t.colors.status.busy,
  }[current.tone];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: t.spacing.lg,
        right: t.spacing.lg,
        bottom: insets.bottom + 72,
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
      }}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        onPress={hide}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing.sm,
          backgroundColor: t.isDark ? t.colors.surfaceElevated : '#0A1628',
          borderRadius: t.radii.md,
          paddingVertical: t.spacing.md,
          paddingHorizontal: t.spacing.lg,
          borderLeftWidth: 4,
          borderLeftColor: toneColor,
          ...t.elevation(3),
        }}
      >
        <Icon name={ICONS[current.tone]} size={20} color={toneColor} />
        <Text variant="callout" color="#FFFFFF" style={{ flex: 1 }}>
          {current.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
