import { CONNECTOR_META, type Review } from '@echargex/shared';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Avatar, Badge, Button, Card, RatingStars, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

export interface ReviewCardProps {
  review: Review;
  stationName?: string;
  compact?: boolean;
  onPress?: () => void;
  /** When provided, shows a reply composer for reviews without a vendor reply. */
  onReply?: (message: string) => Promise<unknown>;
}

const MAX_REPLY = 500;

export const ReviewCard = React.memo(function ReviewCard({ review, stationName, compact, onPress, onReply }: ReviewCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const send = async () => {
    const message = draft.trim();
    if (message.length < 2) {
      setError(tr('reviews.replyTooShort'));
      return;
    }
    if (!onReply) return;
    setSending(true);
    setError(undefined);
    try {
      await onReply(message);
      setComposing(false);
      setDraft('');
    } catch {
      // The caller surfaces the error (toast); keep the draft so nothing is lost.
    } finally {
      setSending(false);
    }
  };

  return (
    <Card padding="md" onPress={onPress} testID={`review-${review.id}`} accessibilityLabel={onPress ? `${review.userName}, ${review.rating} / 5` : undefined}>
      <View style={{ gap: t.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <Avatar name={review.userName} size={36} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {review.userName}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {[stationName, formatRelativeTime(review.createdAt)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <RatingStars value={review.rating} size={14} />
        </View>
        {review.comment ? (
          <Text variant="callout" numberOfLines={compact ? 2 : undefined}>
            {review.comment}
          </Text>
        ) : (
          <Text variant="callout" color="textSubtle">
            {tr('reviews.noComment')}
          </Text>
        )}
        {!compact && (review.connectorType || review.chargedSuccessfully !== undefined) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
            {review.connectorType ? <Badge size="sm" tone="neutral" icon={CONNECTOR_META[review.connectorType].icon} label={CONNECTOR_META[review.connectorType].short ?? review.connectorType} /> : null}
            {review.chargedSuccessfully !== undefined ? (
              <Badge
                size="sm"
                tone={review.chargedSuccessfully ? 'success' : 'danger'}
                icon={review.chargedSuccessfully ? 'check' : 'close'}
                label={review.chargedSuccessfully ? tr('reviews.charged') : tr('reviews.notCharged')}
              />
            ) : null}
          </View>
        ) : null}
        {review.vendorReply ? (
          <View
            style={{
              marginTop: t.spacing.xs,
              padding: t.spacing.md,
              borderRadius: t.radii.md,
              backgroundColor: t.colors.surfaceAlt,
              borderLeftWidth: 3,
              borderLeftColor: t.colors.primary,
              gap: 2,
            }}
          >
            <Text variant="captionStrong" color="textMuted">
              {tr('reviews.yourReply')} · {formatRelativeTime(review.vendorReply.createdAt)}
            </Text>
            <Text variant="callout">{review.vendorReply.message}</Text>
          </View>
        ) : !compact && onReply ? (
          composing ? (
            <View style={{ gap: t.spacing.sm }}>
              <TextField
                label={tr('reviews.replyLabel')}
                placeholder={tr('reviews.replyPlaceholder')}
                value={draft}
                onChangeText={(v) => {
                  setDraft(v);
                  if (error) setError(undefined);
                }}
                multiline
                maxLength={MAX_REPLY}
                error={error}
                helper={tr('reviews.replyHelper', { count: draft.length, max: MAX_REPLY })}
                autoFocus
                testID={`reply-input-${review.id}`}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: t.spacing.sm }}>
                <Button size="sm" variant="ghost" title={tr('reviews.cancel')} onPress={() => setComposing(false)} disabled={sending} />
                <Button size="sm" title={tr('reviews.send')} leftIcon="send" loading={sending} onPress={send} testID={`reply-send-${review.id}`} />
              </View>
            </View>
          ) : (
            <Button
              size="sm"
              variant="outline"
              title={tr('reviews.reply')}
              leftIcon="reply-outline"
              onPress={() => setComposing(true)}
              style={{ alignSelf: 'flex-start' }}
              accessibilityLabel={tr('reviews.replyA11y', { name: review.userName })}
            />
          )
        ) : null}
      </View>
    </Card>
  );
});
