import type { ConnectorType } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useAddReview, useStation, useStationReviews } from '@/api/hooks';
import { IconButton, LoadingState, Screen, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

import { ReviewForm } from '../ReviewForm';
import { toCreateReviewRequest, type ReviewFormInput, type ReviewFormValues } from '../schemas';

/** Modal review composer. */
export default function WriteReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const station = useStation(id);
  const addReview = useAddReview(id);
  const userId = useSessionStore((s) => s.user?.id);
  const reviews = useStationReviews(id);
  // One review per driver per station: resubmitting updates it, so prefill the driver's existing one.
  // Reviews are newest-first and an update bumps createdAt, so the loaded pages almost always contain it.
  const existing = useMemo(
    () => (userId ? reviews.data?.pages.flatMap((p) => p.items).find((r) => r.userId === userId) : undefined),
    [reviews.data, userId],
  );
  const initialValues = useMemo<ReviewFormInput | undefined>(
    () =>
      existing
        ? {
            rating: existing.rating,
            comment: existing.comment ?? '',
            connectorType: existing.connectorType,
            chargedSuccessfully: existing.chargedSuccessfully,
          }
        : undefined,
    [existing],
  );
  const connectorTypes = useMemo<ConnectorType[]>(
    () => Array.from(new Set((station.data?.connectors ?? []).map((c) => c.type))),
    [station.data],
  );

  const onSubmit = async (values: ReviewFormValues) => {
    try {
      const req = toCreateReviewRequest(values);
      await addReview.mutateAsync(req);
      analytics.track('review_submitted', {
        station_id: id,
        rating: req.rating,
        has_comment: !!req.comment,
        charged_successfully: req.chargedSuccessfully ?? null,
        connector_type: req.connectorType ?? null,
        is_update: !!existing,
      });
      haptics.success();
      toast.success(existing ? tr('review.updated') : tr('review.submitted'));
      router.back();
    } catch (e) {
      logger.warn('review', 'Submit failed', e);
      haptics.error();
      toast.error(`${tr('review.failed')}. ${getErrorMessage(e)}`);
    }
  };

  return (
    <Screen edges={['bottom']} keyboardAvoiding testID="write-review-screen">
      <Stack.Screen
        options={{
          presentation: 'modal',
          headerShown: true,
          title: existing ? tr('review.updateTitle') : tr('review.title'),
          headerLeft: () => <IconButton icon="close" accessibilityLabel={tr('review.close')} onPress={() => router.back()} />,
        }}
      />
      {station.isPending || (reviews.isPending && !!userId) ? (
        <LoadingState />
      ) : (
        <>
          {station.data ? (
            <Text variant="callout" color="textMuted" align="center" style={{ marginBottom: t.spacing.lg }} numberOfLines={2}>
              {station.data.name} · {station.data.vendorName}
            </Text>
          ) : null}
          {existing ? (
            <Text variant="caption" color="textMuted" align="center" style={{ marginBottom: t.spacing.lg }} testID="review-existing-note">
              {tr('review.existingNote', { time: formatRelativeTime(existing.createdAt) })}
            </Text>
          ) : null}
          <ReviewForm
            key={existing?.id ?? 'new'}
            connectorTypes={connectorTypes}
            onSubmit={onSubmit}
            submitting={addReview.isPending}
            initialValues={initialValues}
            isUpdate={!!existing}
          />
        </>
      )}
    </Screen>
  );
}
