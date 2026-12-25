import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, Pressable, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useLogin } from '@/api/hooks/auth';
import { Banner, Button, Divider, FormTextField, Screen, Text } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { AuthHeader } from '../components/AuthHeader';
import { DemoAccountsCard } from '../components/DemoAccountsCard';
import type { DemoAccount } from '../demoAccounts';
import { applyServerFieldErrors } from '../formErrors';
import { safeRedirect } from '../redirect';
import { createSignInSchema, type SignInValues } from '../schemas';

export default function SignInScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  const params = useLocalSearchParams<{ redirect?: string; email?: string }>();
  const redirect = safeRedirect(params.redirect);
  const login = useLogin();
  const schema = useMemo(() => createSignInSchema((key, options) => (options ? tr(key, options) : tr(key))), [tr]);

  const { control, handleSubmit, setValue, setFocus, clearErrors, getValues, setError } = useForm<SignInValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: typeof params.email === 'string' ? params.email : '', password: '' },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  // Returning here via router.dismissTo(…, { email }) updates params on the mounted screen.
  useEffect(() => {
    if (typeof params.email === 'string' && params.email) setValue('email', params.email);
  }, [params.email, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    Keyboard.dismiss();
    try {
      await login.mutateAsync({ email: values.email.trim().toLowerCase(), password: values.password });
      haptics.success();
      router.replace(redirect ?? '/');
    } catch (e) {
      // Summary is rendered from `login.error` (logged by the global mutation handler); field-level
      // validation errors from the API are shown inline.
      applyServerFieldErrors(e, setError, ['email', 'password']);
      haptics.error();
    }
  });

  const fillDemo = (account: DemoAccount) => {
    login.reset();
    clearErrors();
    setValue('email', account.email, { shouldDirty: true });
    setValue('password', account.password, { shouldDirty: true });
    AccessibilityInfo.announceForAccessibility(tr('demo.filled', { role: tr(account.labelKey) }));
  };

  const busy = login.isPending;

  return (
    <Screen keyboardAvoiding edges={['bottom']} testID="sign-in-screen">
      <Stack.Screen options={{ title: '' }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.lg }}>
        <AuthHeader showServices title={tr('signIn.title')} subtitle={redirect ? tr('signIn.subtitleRedirect') : tr('signIn.subtitle')} />

        {login.isError ? (
          <Banner tone="danger" icon="alert-circle-outline" title={tr('signIn.errorTitle')} message={getErrorMessage(login.error)} />
        ) : null}

        <View style={{ gap: t.spacing.md }}>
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
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus('password')}
            editable={!busy}
            testID="sign-in-email"
          />
          <FormTextField
            control={control}
            name="password"
            label={tr('fields.password')}
            placeholder={tr('fields.passwordPlaceholder')}
            leftIcon="lock-outline"
            secureTextEntry
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => onSubmit()}
            editable={!busy}
            testID="sign-in-password"
          />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={tr('signIn.forgot')}
            onPress={() => {
              const email = getValues('email').trim();
              router.push(email ? { pathname: '/forgot-password', params: { email } } : '/forgot-password');
            }}
            hitSlop={8}
            style={{ alignSelf: 'flex-end', minHeight: t.layout.minTouchTarget, justifyContent: 'center' }}
          >
            <Text variant="label" color="primary">
              {tr('signIn.forgot')}
            </Text>
          </Pressable>
        </View>

        <Button title={tr('signIn.submit')} size="lg" loading={busy} onPress={() => onSubmit()} fullWidth testID="sign-in-submit" />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <Divider style={{ flex: 1 }} />
          <Text variant="caption" color="textMuted">
            {tr('common.or')}
          </Text>
          <Divider style={{ flex: 1 }} />
        </View>

        <View style={{ gap: t.spacing.sm }}>
          <Button
            title={tr('signIn.createAccount')}
            variant="outline"
            leftIcon="account-plus-outline"
            onPress={() => router.push(redirect ? { pathname: '/sign-up', params: { redirect } } : '/sign-up')}
            disabled={busy}
            fullWidth
          />
          <Button
            title={tr('signIn.guest')}
            variant="ghost"
            onPress={() => router.replace('/explore')}
            disabled={busy}
            fullWidth
            accessibilityHint={tr('signIn.guestHint')}
          />
        </View>

        {isDemoMode ? <DemoAccountsCard onSelect={fillDemo} disabled={busy} /> : null}
      </View>
    </Screen>
  );
}
