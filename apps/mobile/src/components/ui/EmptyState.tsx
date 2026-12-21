import { Image, type ImageSource } from 'expo-image';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface EmptyStateProps {
  title: string;
  message?: string;
  icon?: IconName | string;
  image?: ImageSource | number;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ title, message, icon, image, actionLabel, onAction, secondaryActionLabel, onSecondaryAction, style }: EmptyStateProps) {
  const t = useTheme();
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', padding: t.spacing.xxl, gap: t.spacing.md, flexGrow: 1 }, style]}>
      {image ? (
        <Image source={image} style={{ width: 220, height: 165 }} contentFit="contain" accessibilityIgnoresInvertColors />
      ) : icon ? (
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={36} color="primary" />
        </View>
      ) : null}
      <Text variant="h3" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="callout" color="textMuted" align="center" style={{ maxWidth: 320 }}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={{ marginTop: t.spacing.sm }} /> : null}
      {secondaryActionLabel && onSecondaryAction ? <Button title={secondaryActionLabel} variant="ghost" onPress={onSecondaryAction} /> : null}
    </View>
  );
}
