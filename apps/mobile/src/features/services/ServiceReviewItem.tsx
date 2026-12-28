import type { RatingSummary, ServiceReview } from '@echargex/shared';
import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar, Icon, RatingStars, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatRating, formatRelativeTime } from '@/utils/format';

/** One driver review of a partner service: author, stars, relative date, comment. */
export const ServiceReviewItem = memo(function ServiceReviewItem({ review }: { review: ServiceReview }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const when = formatRelativeTime(review.createdAt);
  return (
    <View
      testID={`service-review-${review.id}`}
      accessible
      accessibilityLabel={tr('serviceReviews.itemA11y', {
        author: review.authorName,
        rating: review.rating,
        when,
        comment: review.comment ?? '',
      }).trim()}
      style={{ gap: t.spacing.sm, paddingVertical: t.spacing.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <Avatar name={review.authorName} size={40} />
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {review.authorName}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm }}>
            <RatingStars value={review.rating} size={14} />
            <Text variant="caption" color="textMuted">
              {when}
            </Text>
          </View>
        </View>
      </View>
      {review.comment ? <Text variant="body">{review.comment}</Text> : null}
    </View>
  );
});

/** Average + stars + review count for a partner service. */
export function ServiceRatingSummary({ rating, testID }: { rating: RatingSummary; testID?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  if (rating.count === 0) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={tr('serviceReviews.noneTitle')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}
      >
        <View
          style={{
            width: t.layout.minTouchTarget,
            height: t.layout.minTouchTarget,
            borderRadius: t.radii.pill,
            backgroundColor: t.colors.toneBg.warning,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="star-outline" size={24} color={t.colors.toneFg.warning} />
        </View>
        <Text variant="title" style={{ flex: 1 }}>
          {tr('serviceReviews.noneTitle')}
        </Text>
      </View>
    );
  }
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={tr('serviceReviews.summaryA11y', {
        rating: formatRating(rating.average),
        count: rating.count,
      })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}
    >
      <Text variant="display" tabular>
        {formatRating(rating.average)}
      </Text>
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <RatingStars value={rating.average} size={18} />
        <Text variant="caption" color="textMuted">
          {tr('serviceReviews.basedOn', { count: rating.count })}
        </Text>
      </View>
    </View>
  );
}
