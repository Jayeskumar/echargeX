import { CONNECTOR_META, type Review } from '@echargex/shared';
import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar, Badge, RatingStars, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

export interface ReviewItemProps {
  review: Review;
  /** Operator name for the "Response from …" header. */
  vendorName?: string;
}

/** A single driver review with optional operator reply. */
export const ReviewItem = memo(function ReviewItem({ review, vendorName }: ReviewItemProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  return (
    <View style={{ gap: t.spacing.sm, paddingVertical: t.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <Avatar name={review.userName} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {review.userName}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
            <RatingStars value={review.rating} size={14} />
            <Text variant="caption" color="textMuted">
              {formatRelativeTime(review.createdAt)}
            </Text>
          </View>
        </View>
      </View>

      {review.chargedSuccessfully !== undefined || review.connectorType ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
          {review.chargedSuccessfully !== undefined ? (
            <Badge
              size="sm"
              tone={review.chargedSuccessfully ? 'success' : 'danger'}
              icon={review.chargedSuccessfully ? 'check' : 'close'}
              label={review.chargedSuccessfully ? tr('reviews.chargedOk') : tr('reviews.chargedFailed')}
            />
          ) : null}
          {review.connectorType ? (
            <Badge size="sm" tone="neutral" icon={CONNECTOR_META[review.connectorType].icon} label={CONNECTOR_META[review.connectorType].short ?? review.connectorType} />
          ) : null}
        </View>
      ) : null}

      {review.comment ? <Text variant="body">{review.comment}</Text> : null}

      {review.vendorReply ? (
        <View
          style={{
            marginTop: t.spacing.xs,
            padding: t.spacing.md,
            gap: t.spacing.xs,
            borderRadius: t.radii.md,
            backgroundColor: t.colors.surfaceAlt,
            borderLeftWidth: 3,
            borderLeftColor: t.colors.primary,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.sm }}>
            <Text variant="captionStrong" style={{ flexShrink: 1 }}>
              {vendorName ? tr('reviews.vendorReply', { vendor: vendorName }) : tr('reviews.operatorReply')}
            </Text>
            <Text variant="caption" color="textMuted">
              {formatRelativeTime(review.vendorReply.createdAt)}
            </Text>
          </View>
          <Text variant="callout" color="textMuted">
            {review.vendorReply.message}
          </Text>
        </View>
      ) : null}
    </View>
  );
});
