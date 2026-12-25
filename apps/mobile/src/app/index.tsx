import { Redirect } from 'expo-router';
import React from 'react';

import { usePreferencesStore } from '@/stores/preferences';
import { useSessionStore } from '@/stores/session';

/** Entry router: first-run onboarding → role home (driver super-app home / vendor dashboard / admin console). */
export default function Index() {
  const onboarded = usePreferencesStore((s) => s.onboardingCompleted);
  const role = useSessionStore((s) => (s.tokens ? s.user?.role : null));
  if (!onboarded) return <Redirect href="/onboarding" />;
  if (role === 'VENDOR_ADMIN') return <Redirect href="/vendor" />;
  if (role === 'PLATFORM_ADMIN') return <Redirect href="/admin" />;
  return <Redirect href="/home" />;
}
