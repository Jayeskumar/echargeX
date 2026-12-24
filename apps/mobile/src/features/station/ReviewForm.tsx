import { zodResolver } from '@hookform/resolvers/zod';
import { CONNECTOR_META, type ConnectorType } from '@echargex/shared';
import React from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, RatingStars, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

import { REVIEW_COMMENT_MAX, REVIEW_DEFAULTS, reviewSchema, type ReviewFormInput, type ReviewFormValues } from './schemas';

export interface ReviewFormProps {
  /** Connector types available at the station (for the "connector used" picker). */
  connectorTypes: ConnectorType[];
  onSubmit: (values: ReviewFormValues) => Promise<void> | void;
  submitting?: boolean;
  /** Prefill (e.g. the driver's existing review — submitting again updates it). */
  initialValues?: ReviewFormInput;
  isUpdate?: boolean;
}

/** Review composer: star rating (required), comment (≤ 500), connector used, charged successfully. */
export function ReviewForm({ connectorTypes, onSubmit, submitting, initialValues, isUpdate }: ReviewFormProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const { control, handleSubmit, formState } = useForm<ReviewFormInput, unknown, ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: initialValues ?? REVIEW_DEFAULTS,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const rating = useWatch({ control, name: 'rating' });
  const comment = useWatch({ control, name: 'comment' }) ?? '';
  const msg = (key?: string) => (key ? tr(key, { max: REVIEW_COMMENT_MAX }) : undefined);

  return (
    <View style={{ gap: t.spacing.xxl }}>
      <View style={{ gap: t.spacing.sm, alignItems: 'center' }}>
        <Text variant="title" align="center">
          {tr('review.ratingLabel')}
        </Text>
        <Controller
          control={control}
          name="rating"
          render={({ field: { value, onChange } }) => <RatingStars value={value} onChange={onChange} size={40} />}
        />
        <Text variant="label" color={formState.errors.rating ? 'danger' : 'textMuted'} accessibilityLiveRegion="polite" testID="review-rating-hint">
          {formState.errors.rating ? msg(formState.errors.rating.message) : rating >= 1 && rating <= 5 ? tr(`review.ratingHints.${rating}`) : ' '}
        </Text>
      </View>

      <Controller
        control={control}
        name="comment"
        render={({ field: { value, onChange, onBlur }, fieldState }) => (
          <TextField
            testID="review-comment"
            label={tr('review.commentLabel')}
            placeholder={tr('review.commentPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            maxLength={REVIEW_COMMENT_MAX + 50}
            error={msg(fieldState.error?.message)}
            helper={tr('review.commentCounter', { count: comment.length, max: REVIEW_COMMENT_MAX })}
          />
        )}
      />

      {connectorTypes.length ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text variant="label" color="textMuted">
            {tr('review.connectorLabel')} · {tr('review.connectorOptional')}
          </Text>
          <Controller
            control={control}
            name="connectorType"
            render={({ field: { value, onChange } }) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
                {connectorTypes.map((c) => (
                  <Chip
                    key={c}
                    label={CONNECTOR_META[c].short ?? CONNECTOR_META[c].label}
                    icon={CONNECTOR_META[c].icon}
                    selected={value === c}
                    onPress={() => onChange(value === c ? undefined : c)}
                  />
                ))}
              </View>
            )}
          />
        </View>
      ) : null}

      <View style={{ gap: t.spacing.sm }}>
        <Text variant="label" color="textMuted">
          {tr('review.chargedLabel')}
        </Text>
        <Controller
          control={control}
          name="chargedSuccessfully"
          render={({ field: { value, onChange } }) => (
            <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
              <Chip testID="review-charged-yes" label={tr('review.yes')} icon="check" selected={value === true} onPress={() => onChange(value === true ? undefined : true)} />
              <Chip testID="review-charged-no" label={tr('review.no')} icon="close" selected={value === false} onPress={() => onChange(value === false ? undefined : false)} />
            </View>
          )}
        />
      </View>

      <View style={{ gap: t.spacing.sm }}>
        <Button testID="review-submit" title={isUpdate ? tr('review.updateSubmit') : tr('review.submit')} onPress={() => void handleSubmit(onSubmit)()} loading={submitting} size="lg" />
        <Text variant="caption" color="textMuted" align="center">
          {tr('review.guidelines')}
        </Text>
      </View>
    </View>
  );
}
