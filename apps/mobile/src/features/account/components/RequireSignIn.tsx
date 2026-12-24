import { router, usePathname } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState, Screen } from '@/components/ui';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';

/** Renders children only for signed-in users; guests get a sign-in prompt that returns here afterwards. */
export function RequireSignIn({ children, message }: { children: React.ReactNode; message?: string }) {
  const signedIn = useSessionStore(selectIsSignedIn);
  const pathname = usePathname();
  const { t } = useTranslation('account');
  if (signedIn) return <>{children}</>;
  return (
    <Screen edges={['bottom']}>
      <EmptyState
        icon="account-lock-outline"
        title={t('gate.title')}
        message={message ?? t('gate.message')}
        actionLabel={t('gate.signIn')}
        onAction={() => router.push({ pathname: '/sign-in', params: { redirect: pathname } })}
        secondaryActionLabel={t('gate.signUp')}
        onSecondaryAction={() => router.push({ pathname: '/sign-up', params: { redirect: pathname } })}
      />
    </Screen>
  );
}
