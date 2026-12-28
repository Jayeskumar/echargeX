import React from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage, isApiError } from '@/api/errors';

import { EmptyState } from './EmptyState';

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ error, onRetry, title }: ErrorStateProps) {
  const { t: tr } = useTranslation('common');
  const offline = isApiError(error) && error.isNetworkError;
  return (
    <EmptyState
      icon={offline ? 'wifi-off' : 'alert-circle-outline'}
      title={title ?? (offline ? tr('states.offlineTitle') : tr('states.errorTitle'))}
      message={getErrorMessage(error)}
      actionLabel={onRetry ? tr('actions.retry') : undefined}
      onAction={onRetry}
    />
  );
}
