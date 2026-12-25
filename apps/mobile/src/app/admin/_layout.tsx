import { Redirect, Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { usePortalStackOptions } from '@/features/vendor/navigation';
import { useSessionStore } from '@/stores/session';

/** Platform admin console — PLATFORM_ADMIN only (guests → sign-in, other roles → their home). */
export default function AdminLayout() {
  const { t } = useTranslation('admin');
  const screenOptions = usePortalStackOptions();
  const role = useSessionStore((s) => (s.tokens ? s.user?.role : null));
  if (!role) return <Redirect href={{ pathname: '/sign-in', params: { redirect: '/admin' } }} />;
  if (role !== 'PLATFORM_ADMIN') return <Redirect href="/" />;
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: t('console.title'), headerLargeTitle: false }} />
      <Stack.Screen name="vendor/[id]" options={{ title: t('detail.title') }} />
      <Stack.Screen name="revenue" options={{ title: t('revenue.title') }} />
    </Stack>
  );
}
