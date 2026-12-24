import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

export const MIN_REASON_LENGTH = 10;

export function validateReason(reason: string): 'required' | 'tooShort' | null {
  const v = reason.trim();
  if (!v) return 'required';
  if (v.length < MIN_REASON_LENGTH) return 'tooShort';
  return null;
}

export interface ReasonSheetProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  /** Quick-pick reasons shown as suggestions. */
  suggestions?: string[];
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/** Bottom sheet asking for a mandatory reason (reject / suspend). Cross-platform (no Alert.prompt). */
export function ReasonSheet({ visible, title, message, confirmLabel, suggestions = [], loading, onCancel, onConfirm }: ReasonSheetProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();

  // Reset the draft whenever the sheet closes (state adjusted during render, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (!visible) {
      setReason('');
      setError(undefined);
    }
  }

  const confirm = () => {
    const problem = validateReason(reason);
    if (problem) {
      setError(problem === 'required' ? tr('reason.required') : tr('reason.tooShort', { min: MIN_REASON_LENGTH }));
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: t.colors.overlay }}>
          <View
            testID="reason-sheet"
            style={{
              backgroundColor: t.colors.background,
              borderTopLeftRadius: t.radii.xl,
              borderTopRightRadius: t.radii.xl,
              padding: t.layout.screenPadding,
              paddingBottom: Math.max(insets.bottom, t.spacing.lg),
              gap: t.spacing.md,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <Text variant="h3" style={{ flex: 1 }} accessibilityRole="header">
                {title}
              </Text>
              <IconButton icon="close" accessibilityLabel={tr('reason.cancel')} onPress={onCancel} />
            </View>
            <Text variant="callout" color="textMuted">
              {message}
            </Text>
            {suggestions.length > 0 ? (
              <View style={{ gap: t.spacing.xs }}>
                {suggestions.map((s) => (
                  <Button key={s} size="sm" variant="ghost" title={s} leftIcon="text-box-plus-outline" onPress={() => setReason(s)} style={{ alignSelf: 'flex-start' }} />
                ))}
              </View>
            ) : null}
            <TextField
              label={tr('reason.label')}
              placeholder={tr('reason.placeholder')}
              value={reason}
              onChangeText={(v) => {
                setReason(v);
                if (error) setError(undefined);
              }}
              multiline
              maxLength={500}
              error={error}
              helper={tr('reason.helper')}
              required
              testID="reason-input"
            />
            <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
              <Button title={tr('reason.cancel')} variant="outline" onPress={onCancel} style={{ flex: 1 }} disabled={loading} />
              <Button title={confirmLabel} variant="danger" onPress={confirm} loading={loading} style={{ flex: 1 }} testID="reason-confirm" />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
