import { router, usePathname } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui';

/** Guest placeholder that sends the driver to sign in and back to this screen afterwards. */
export function SignInPrompt({ title, message, icon = 'account-lock-outline' }: { title: string; message: string; icon?: string }) {
  const { t } = useTranslation('driver');
  const pathname = usePathname();
  return (
    <EmptyState
      icon={icon}
      title={title}
      message={message}
      actionLabel={t('kit.signIn')}
      onAction={() => router.push({ pathname: '/sign-in', params: { redirect: pathname } })}
      secondaryActionLabel={t('kit.signUp')}
      onSecondaryAction={() => router.push({ pathname: '/sign-up', params: { redirect: pathname } })}
    />
  );
}
