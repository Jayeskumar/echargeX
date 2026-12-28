import { Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { usePortalStackOptions } from '@/features/vendor/navigation';
import { useSessionStore } from '@/stores/session';

/**
 * Vendor portal stack.
 *  - /vendor/register is public (guests, drivers and admins can start a business sign-up).
 *  - Everything else requires a signed-in VENDOR_ADMIN; otherwise expo-router's guard
 *    replaces the protected screen with the registration screen (which links to sign-in).
 *  - Verification gating (PENDING / REJECTED / SUSPENDED → /vendor/pending) happens in (tabs)/_layout.
 */
export default function VendorLayout() {
  const { t } = useTranslation('vendor');
  const screenOptions = usePortalStackOptions();
  const isVendor = useSessionStore((s) => s.user?.role === 'VENDOR_ADMIN' && !!s.tokens);

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="register" options={{ title: t('register.title') }} />
      <Stack.Protected guard={isVendor} redirectTo="register">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="pending" options={{ title: t('pending.headerTitle'), headerBackVisible: false }} />
        <Stack.Screen name="station/new" options={{ title: t('form.newTitle') }} />
        <Stack.Screen name="station/[id]/index" options={{ title: t('manage.headerTitle') }} />
        <Stack.Screen name="station/[id]/edit" options={{ title: t('form.editTitle') }} />
        <Stack.Screen name="api-keys" options={{ title: t('apiKeys.title') }} />
        <Stack.Screen name="business-profile" options={{ title: t('businessProfile.title') }} />
        <Stack.Screen name="plan" options={{ title: t('changePlan.headerTitle') }} />
        <Stack.Screen name="payout-account" options={{ title: t('payoutAccount.headerTitle') }} />
        <Stack.Screen name="service/new" options={{ title: t('services.newTitle') }} />
        <Stack.Screen name="service/[id]" options={{ title: t('services.editTitle') }} />
      </Stack.Protected>
    </Stack>
  );
}
