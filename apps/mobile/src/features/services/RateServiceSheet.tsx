import { zodResolver } from '@hookform/resolvers/zod';
import { SERVICE_REVIEW_COMMENT_MAX, type ServiceBooking } from '@echargex/shared';
import React, { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useReviewBooking } from '@/api/hooks';
import { Button, Sheet, Text, TextField } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import {
  makeServiceReviewSchema,
  SERVICE_REVIEW_DEFAULTS,
  toServiceReviewInput,
  type ServiceReviewFormValues,
} from './reviewLogic';
import { StarRatingInput } from './StarRatingInput';

export type RateableBooking = Pick<ServiceBooking, 'id' | 'serviceId' | 'serviceTitle' | 'vendorName'>;

export interface RateServiceSheetProps {
  /** The completed booking to rate; null hides the sheet. */
  booking: RateableBooking | null;
  onClose: () => void;
  /** Called with the updated booking (now carrying `review`). */
  onRated?: (booking: ServiceBooking) => void;
}

/** Bottom sheet to rate a completed booking: 1–5 stars + optional comment → POST /me/bookings/:id/review. */
export function RateServiceSheet({ booking, onClose, onRated }: RateServiceSheetProps) {
  // Keep the last booking while the sheet fades out; a new booking remounts the form (fresh draft).
  const [current, setCurrent] = useState<RateableBooking | null>(booking);
  if (booking && booking.id !== current?.id) setCurrent(booking);
  if (!current) return null;
  return (
    <RateServiceForm
      key={current.id}
      booking={current}
      visible={!!booking}
      onClose={onClose}
      onRated={onRated}
    />
  );
}

function RateServiceForm({
  booking,
  visible,
  onClose,
  onRated,
}: {
  booking: RateableBooking;
  visible: boolean;
  onClose: () => void;
  onRated?: (b: ServiceBooking) => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const review = useReviewBooking();
  const schema = useMemo(
    () =>
      makeServiceReviewSchema({
        rating: tr('rateService.errors.rating'),
        tooLong: tr('rateService.errors.tooLong', { max: SERVICE_REVIEW_COMMENT_MAX }),
      }),
    [tr],
  );
  const { control, handleSubmit, formState } = useForm<ServiceReviewFormValues>({
    resolver: zodResolver(schema),
    defaultValues: SERVICE_REVIEW_DEFAULTS,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const rating = useWatch({ control, name: 'rating' });
  const comment = useWatch({ control, name: 'comment' }) ?? '';
  const ratingError = formState.errors.rating?.message;

  const onSubmit = handleSubmit((values) => {
    const input = toServiceReviewInput(values);
    review.mutate(
      { id: booking.id, input },
      {
        onSuccess: (updated) => {
          haptics.success();
          analytics.track('service_reviewed', {
            service_id: booking.serviceId,
            rating: input.rating,
            has_comment: !!input.comment,
          });
          toast.success(tr('rateService.thanks'));
          onRated?.(updated);
          onClose();
        },
        onError: (e) => {
          haptics.error();
          logger.warn('services', 'Review booking failed', e);
          if (isApiError(e) && e.code === 'CONFLICT') {
            toast.info(tr('rateService.alreadyRated'));
            onClose();
          } else {
            toast.error(getErrorMessage(e));
          }
        },
      },
    );
  });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      testID="rate-service-sheet"
      title={tr('rateService.title')}
      subtitle={`${booking.serviceTitle} · ${booking.vendorName}`}
      footer={
        <Button
          testID="rate-service-submit"
          size="lg"
          leftIcon="send-outline"
          title={tr('rateService.submit')}
          loading={review.isPending}
          onPress={() => void onSubmit()}
        />
      }
    >
      <View style={{ alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.sm }}>
        <Text variant="title" align="center">
          {tr('rateService.question', { vendor: booking.vendorName })}
        </Text>
        <Controller
          control={control}
          name="rating"
          render={({ field: { value, onChange } }) => (
            <StarRatingInput testID="rate-service-stars" value={value} onChange={onChange} size={40} />
          )}
        />
        <Text
          testID="rate-service-hint"
          variant="label"
          align="center"
          color={ratingError ? 'danger' : 'textMuted'}
          accessibilityLiveRegion="polite"
        >
          {ratingError ??
            (rating >= 1 && rating <= 5 ? tr(`rateService.hints.${rating}`) : tr('rateService.pickRating'))}
        </Text>
      </View>
      <Controller
        control={control}
        name="comment"
        render={({ field: { value, onChange, onBlur }, fieldState }) => (
          <TextField
            testID="rate-service-comment"
            label={tr('rateService.commentLabel')}
            placeholder={tr('rateService.commentPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            maxLength={SERVICE_REVIEW_COMMENT_MAX}
            leftIcon="comment-text-outline"
            error={fieldState.error?.message}
            helper={tr('rateService.counter', { count: comment.length, max: SERVICE_REVIEW_COMMENT_MAX })}
          />
        )}
      />
      <Text variant="caption" color="textMuted" align="center">
        {tr('rateService.guidelines')}
      </Text>
    </Sheet>
  );
}
