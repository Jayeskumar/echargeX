import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export interface ScreenProps {
  children: React.ReactNode;
  /** Wrap content in a ScrollView (default true). */
  scroll?: boolean;
  /** Horizontal + vertical padding using theme spacing (default true). */
  padded?: boolean;
  /** Safe-area edges to pad (default: top only when there's no native header — pass [] inside stacks with headers). */
  edges?: Edge[];
  keyboardAvoiding?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: React.ReactNode;
  background?: 'background' | 'surface';
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle'>;
  testID?: string;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ['top'],
  keyboardAvoiding = false,
  refreshing,
  onRefresh,
  footer,
  background = 'background',
  contentContainerStyle,
  scrollProps,
  testID,
}: ScreenProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pad: ViewStyle = {
    paddingTop: (edges.includes('top') ? insets.top : 0) + (padded ? t.spacing.lg : 0),
    paddingBottom: (edges.includes('bottom') && !footer ? insets.bottom : 0) + (padded ? t.spacing.xxl : 0),
    paddingLeft: (edges.includes('left') ? insets.left : 0) + (padded ? t.layout.screenPadding : 0),
    paddingRight: (edges.includes('right') ? insets.right : 0) + (padded ? t.layout.screenPadding : 0),
  };
  const body = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.colors.primary} colors={[t.colors.primary]} /> : undefined
      }
      contentContainerStyle={[pad, { flexGrow: 1 }, contentContainerStyle]}
      {...scrollProps}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, pad, contentContainerStyle]}>{children}</View>
  );
  const content = (
    <View style={{ flex: 1, backgroundColor: t.colors[background] }} testID={testID}>
      {body}
      {footer ? (
        <View
          style={{
            paddingHorizontal: t.layout.screenPadding,
            paddingTop: t.spacing.md,
            paddingBottom: Math.max(insets.bottom, t.spacing.md),
            borderTopWidth: 1,
            borderTopColor: t.colors.border,
            backgroundColor: t.colors.surface,
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
  if (!keyboardAvoiding) return content;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {content}
    </KeyboardAvoidingView>
  );
}
