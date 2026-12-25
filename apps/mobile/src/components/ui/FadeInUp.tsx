import React, { useEffect, useState } from 'react';
import { Animated, Easing, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { useReducedMotion } from './useReducedMotion';

export interface FadeInUpProps extends Omit<ViewProps, 'style'> {
  children: React.ReactNode;
  /** Position in a staggered group: delay = index × `theme.motion.stagger` (+ `delay`). */
  index?: number;
  /** Extra delay in ms. */
  delay?: number;
  /** Duration in ms (default `theme.motion.slow`). */
  duration?: number;
  /** Travel distance in dp (default `theme.motion.enterOffset`; 0 = fade only). */
  offset?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lightweight mount animation (fade + rise) on the native driver. Renders instantly when the user
 * has "Reduce motion" on. Use for section/list entrances — not for every row of a long list.
 */
export function FadeInUp({ children, index = 0, delay = 0, duration, offset, style, ...rest }: FadeInUpProps) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const distance = offset ?? t.motion.enterOffset;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: duration ?? t.motion.slow,
      delay: delay + index * t.motion.stagger,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, index, progress, reduceMotion, t.motion.slow, t.motion.stagger]);

  const animated = {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  };
  return (
    <Animated.View {...rest} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

/** Fade-only variant of {@link FadeInUp}. */
export function FadeIn(props: Omit<FadeInUpProps, 'offset'>) {
  return <FadeInUp {...props} offset={0} />;
}
