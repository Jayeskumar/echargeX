import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useRequestPasswordReset } from '@/api/hooks/auth';
import { Banner, Button, EmptyState, FormTextField, Screen } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { AuthHeader } from '../components/AuthHeader';
import { applyServerFieldErrors } from '../formErrors';
import { createForgotPasswordSchema, type ForgotPasswordValues } from '../schemas';

export default function ForgotPasswordScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  const params = useLocalSearchParams<{ email?: string }>();
  const reset = useRequestPasswordReset();
  const schema = useMemo(() => createForgotPasswordSchema((key, options) => (options ? tr(key, options) : tr(key))), [tr]);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const { control, handleSubmit, getValues, setError } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: typeof params.email === 'string' ? params.email : '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    Keyboard.dismiss();
    const normalized = email.trim().toLowerCase();
    try {
      await reset.mutateAsync(normalized);
    } catch (e) {
      if (applyServerFieldErrors(e, setError, ['email'])) {
        haptics.error();
        return;
      }
      // Only surface transport problems. Any "not found" style answer is treated as success
      // so the screen never reveals whether an account exists (no account enumeration).
      if (isApiError(e) && (e.isNetworkError || e.code === 'RATE_LIMITED' || e.code === 'INTERNAL')) {
        haptics.error();
        return;
      }
    }
    haptics.success();
    analytics.track('auth_password_reset_requested');
    setSentTo(normalized);
  });

  const showError = reset.isError && isApiError(reset.error) && (reset.error.isNetworkError || reset.error.code === 'RATE_LIMITED' || reset.error.code === 'INTERNAL');

  if (sentTo) {
    return (
      <Screen edges={['bottom']} testID="forgot-password-sent">
        <Stack.Screen options={{ title: '' }} />
        <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', flexGrow: 1, gap: t.spacing.lg }}>
          <EmptyState
            icon="email-check-outline"
            title={tr('forgot.sentTitle')}
            message={tr('forgot.sentMessage', { email: sentTo })}
            actionLabel={tr('forgot.backToSignIn')}
            onAction={() => router.dismissTo({ pathname: '/sign-in', params: { email: sentTo } })}
            secondaryActionLabel={tr('forgot.tryAgain')}
            onSecondaryAction={() => {
              reset.reset();
              setSentTo(null);
            }}
          />
          {isDemoMode ? <Banner tone="info" icon="flask-outline" message={tr('forgot.demoNote')} /> : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen keyboardAvoiding edges={['bottom']} testID="forgot-password-screen">
      <Stack.Screen options={{ title: '' }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.lg }}>
        <AuthHeader title={tr('forgot.title')} subtitle={tr('forgot.subtitle')} />
        {showError ? <Banner tone="danger" icon="alert-circle-outline" message={getErrorMessage(reset.error)} /> : null}
        <FormTextField
          control={control}
          name="email"
          label={tr('fields.email')}
          placeholder={tr('fields.emailPlaceholder')}
          leftIcon="email-outline"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => onSubmit()}
          editable={!reset.isPending}
          autoFocus={!getValues('email')}
        />
        <Button title={tr('forgot.submit')} size="lg" loading={reset.isPending} onPress={() => onSubmit()} fullWidth />
        <Button title={tr('forgot.backToSignIn')} variant="ghost" onPress={() => router.dismissTo('/sign-in')} fullWidth />
      </View>
    </Screen>
  );
}
