import type { RatingSummary as RatingSummaryT, Review } from '@echargex/shared';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RatingStars, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatRating } from '@/utils/format';

/** Star histogram (5 → 1) computed from the reviews provided. */
export function ratingDistribution(reviews: Pick<Review, 'rating'>[]): Record<1 | 2 | 3 | 4 | 5, number> {
  const d = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of reviews) d[r.rating]++;
  return d;
}

/** Average + count + distribution bars. */
export function RatingSummary({ rating, reviews }: { rating: RatingSummaryT; reviews: Pick<Review, 'rating'>[] }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const dist = useMemo(() => ratingDistribution(reviews), [reviews]);
  const max = Math.max(1, ...Object.values(dist));
  return (
    <View style={{ flexDirection: 'row', gap: t.spacing.xl, alignItems: 'center' }}>
      <View style={{ alignItems: 'center', gap: t.spacing.xs, minWidth: 96 }}>
        <Text variant="display" tabular>
          {formatRating(rating.average)}
        </Text>
        <RatingStars value={rating.average} size={16} />
        <Text variant="caption" color="textMuted" align="center">
          {tr('reviews.basedOn', { count: rating.count })}
        </Text>
      </View>
      <View style={{ flex: 1, gap: t.spacing.xs }}>
        {([5, 4, 3, 2, 1] as const).map((stars) => (
          <View
            key={stars}
            accessible
            accessibilityLabel={tr('reviews.distributionA11y', { stars, count: dist[stars] })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}
          >
            <Text variant="captionStrong" color="textMuted" tabular style={{ width: 12 }}>
              {stars}
            </Text>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: t.colors.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ width: `${(dist[stars] / max) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: t.colors.status.busy }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
