import React from 'react';

import { getErrorMessage, isApiError } from '@/api/errors';

import { EmptyState } from './EmptyState';

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ error, onRetry, title }: ErrorStateProps) {
  const offline = isApiError(error) && error.isNetworkError;
  return (
    <EmptyState
      icon={offline ? 'wifi-off' : 'alert-circle-outline'}
      title={title ?? (offline ? "You're offline" : 'Something went wrong')}
      message={getErrorMessage(error)}
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
    />
  );
}
