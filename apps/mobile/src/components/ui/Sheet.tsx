import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { useReducedMotion } from './useReducedMotion';

export interface SheetProps {
  visible: boolean;
  /** Called on backdrop tap, close button and Android back (when `dismissible`). */
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Sticky footer (primary action). Stays above the keyboard. */
  footer?: React.ReactNode;
  /** Allow closing via backdrop/back/close button (default true). */
  dismissible?: boolean;
  /** Show the close (×) button in the header (default true when a title is set). */
  showClose?: boolean;
  /** Max height as a fraction of the window (default 0.9). */
  maxHeightRatio?: number;
  /** Wrap children in a ScrollView (default true). */
  scrollable?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Accessible label for the close controls (default common:actions.close). */
  closeLabel?: string;
  testID?: string;
}

/**
 * Modal bottom sheet: slides up over a scrim, keyboard-safe (inputs and footer stay visible),
 * respects safe-area + reduce-motion, traps screen-reader focus (`accessibilityViewIsModal`).
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  dismissible = true,
  showClose,
  maxHeightRatio = 0.9,
  scrollable = true,
  contentStyle,
  closeLabel,
  testID,
}: SheetProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('common');
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [translate] = useState(() => new Animated.Value(visible ? 0 : 1));
  const close = closeLabel ?? tr('actions.close');
  const withClose = showClose ?? !!title;

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      translate.setValue(0);
      return;
    }
    translate.setValue(1);
    const anim = Animated.timing(translate, { toValue: 0, duration: t.motion.normal + 60, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [visible, reduceMotion, translate, t.motion.normal]);

  const requestClose = () => {
    if (dismissible) onClose();
  };

  const Body = scrollable ? ScrollView : View;
  const bodyProps = scrollable
    ? { keyboardShouldPersistTaps: 'handled' as const, bounces: false, contentContainerStyle: [{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.lg, gap: t.spacing.md }, contentStyle] }
    : { style: [{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.lg, gap: t.spacing.md }, contentStyle] };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={requestClose} statusBarTranslucent navigationBarTranslucent testID={testID}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.scrim }]}
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel={close}
          disabled={!dismissible}
          testID={testID ? `${testID}-backdrop` : undefined}
        />
        <View style={styles.end} pointerEvents="box-none">
          <Animated.View
            accessibilityViewIsModal
            style={[
              {
                maxHeight: height * maxHeightRatio,
                backgroundColor: t.colors.surfaceElevated,
                borderTopLeftRadius: t.radii.xxl,
                borderTopRightRadius: t.radii.xxl,
                paddingBottom: footer ? 0 : Math.max(insets.bottom, t.spacing.lg),
                borderTopWidth: t.isDark ? 1 : 0,
                borderColor: t.colors.highlight,
                ...t.elevation(3),
              },
              { transform: [{ translateY: translate.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.6] }) }] },
            ]}
          >
            <View style={{ alignItems: 'center', paddingTop: t.spacing.sm, paddingBottom: t.spacing.xs }}>
              <View style={{ width: 40, height: 5, borderRadius: t.radii.pill, backgroundColor: t.colors.borderStrong }} />
            </View>
            {title || withClose ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: t.layout.screenPadding, paddingRight: t.spacing.xs, gap: t.spacing.sm, minHeight: t.layout.minTouchTarget }}>
                <View style={{ flex: 1, paddingVertical: t.spacing.xs }}>
                  {title ? (
                    <Text variant="h3" accessibilityRole="header">
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text variant="callout" color="textMuted">
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {withClose && dismissible ? <IconButton icon="close" accessibilityLabel={close} onPress={onClose} testID={testID ? `${testID}-close` : undefined} /> : null}
              </View>
            ) : null}
            <Body {...bodyProps}>{children}</Body>
            {footer ? (
              <View
                style={{
                  paddingHorizontal: t.layout.screenPadding,
                  paddingTop: t.spacing.md,
                  paddingBottom: Math.max(insets.bottom, t.spacing.md),
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: t.colors.border,
                  gap: t.spacing.sm,
                }}
              >
                {footer}
              </View>
            ) : null}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  end: { flex: 1, justifyContent: 'flex-end' },
});
