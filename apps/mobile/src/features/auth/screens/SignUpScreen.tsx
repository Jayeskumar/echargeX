import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Keyboard, Pressable, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useRegisterDriver } from '@/api/hooks/auth';
import { Banner, Button, FormTextField, Screen, Text } from '@/components/ui';
import { env } from '@/config/env';
import { openInAppBrowser } from '@/features/account/links';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { AuthHeader } from '../components/AuthHeader';
import { Checkbox } from '../components/Checkbox';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { applyServerFieldErrors } from '../formErrors';
import { safeRedirect } from '../redirect';
import { createSignUpSchema, toRegisterRequest, type SignUpValues } from '../schemas';

const FIELDS = ['name', 'email', 'phone', 'password'] as const;

export default function SignUpScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  const params = useLocalSearchParams<{ redirect?: string }>();
  const redirect = safeRedirect(params.redirect);
  const register = useRegisterDriver();
  const schema = useMemo(() => createSignUpSchema((key, options) => (options ? tr(key, options) : tr(key))), [tr]);

  const { control, handleSubmit, setFocus, setError, getValues } = useForm<SignUpValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', password: '', confirmPassword: '', acceptTerms: false },
    mode: 'onTouched',
  });
  const password = useWatch({ control, name: 'password' });

  const onSubmit = handleSubmit(async (values) => {
    Keyboard.dismiss();
    try {
      const session = await register.mutateAsync(toRegisterRequest(values));
      haptics.success();
      toast.success(tr('signUp.success', { name: session.user.name.split(' ')[0] }));
      router.replace(redirect ?? '/');
    } catch (e) {
      haptics.error();
      applyServerFieldErrors(e, setError, FIELDS);
    }
  });

  const busy = register.isPending;
  const conflict = isApiError(register.error) && register.error.code === 'CONFLICT';

  return (
    <Screen keyboardAvoiding edges={['bottom']} testID="sign-up-screen">
      <Stack.Screen options={{ title: '' }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.lg }}>
        <AuthHeader showServices title={tr('signUp.title')} subtitle={tr('signUp.subtitle')} />

        {register.isError ? (
          <Banner
            tone="danger"
            icon="alert-circle-outline"
            message={conflict ? tr('signUp.conflict') : getErrorMessage(register.error)}
            actionLabel={conflict ? tr('signUp.goToSignIn') : undefined}
            onAction={conflict ? () => router.dismissTo({ pathname: '/sign-in', params: { email: getValues('email').trim(), ...(redirect ? { redirect } : {}) } }) : undefined}
          />
        ) : null}

        <View style={{ gap: t.spacing.md }}>
          <FormTextField
            control={control}
            name="name"
            label={tr('fields.name')}
            placeholder={tr('fields.namePlaceholder')}
            leftIcon="account-outline"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus('email')}
            editable={!busy}
            required
          />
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
            onSubmitEditing={() => setFocus('phone')}
            editable={!busy}
            required
          />
          <FormTextField
            control={control}
            name="phone"
            label={tr('fields.phoneOptional')}
            placeholder={tr('fields.phonePlaceholder')}
            helper={tr('fields.phoneHelper')}
            leftIcon="phone-outline"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus('password')}
            editable={!busy}
          />
          <View style={{ gap: t.spacing.sm }}>
            <FormTextField
              control={control}
              name="password"
              label={tr('fields.newPassword')}
              placeholder={tr('fields.newPasswordPlaceholder')}
              leftIcon="lock-outline"
              secureTextEntry
              secureToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              passwordRules="minlength: 8; required: lower; required: digit;"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('confirmPassword')}
              editable={!busy}
              required
            />
            <PasswordStrengthMeter password={password ?? ''} />
          </View>
          <FormTextField
            control={control}
            name="confirmPassword"
            label={tr('fields.confirmPassword')}
            placeholder={tr('fields.confirmPasswordPlaceholder')}
            leftIcon="lock-check-outline"
            secureTextEntry
            secureToggle
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
            editable={!busy}
            required
          />
          <Controller
            control={control}
            name="acceptTerms"
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <Checkbox checked={value} onChange={onChange} label={tr('signUp.termsA11y')} error={error?.message} testID="sign-up-terms">
                <Text variant="callout" color="textMuted">
                  {/* One translatable sentence so each language can put the links in its own word order. */}
                  <Trans
                    t={tr}
                    i18nKey="signUp.termsSentence"
                    components={{
                      terms: <Text variant="callout" color="primary" accessibilityRole="link" onPress={() => openInAppBrowser(env.termsUrl, t.colors.surface)} />,
                      privacy: <Text variant="callout" color="primary" accessibilityRole="link" onPress={() => openInAppBrowser(env.privacyUrl, t.colors.surface)} />,
                    }}
                  />
                </Text>
              </Checkbox>
            )}
          />
        </View>

        <Button title={tr('signUp.submit')} size="lg" loading={busy} onPress={() => onSubmit()} fullWidth testID="sign-up-submit" />

        <Pressable
          accessibilityRole="link"
          accessibilityLabel={tr('signUp.haveAccount')}
          onPress={() => router.dismissTo(redirect ? { pathname: '/sign-in', params: { redirect } } : '/sign-in')}
          style={{ minHeight: t.layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="callout" color="textMuted">
            {tr('signUp.haveAccountPrefix')}{' '}
            <Text variant="callout" color="primary" weight="600">
              {tr('common.signIn')}
            </Text>
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}
