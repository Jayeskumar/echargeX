import { ISSUE_CATEGORY_META, type IssueReport, type IssueStatus } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Button, Card, Icon, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';
import { formatRelativeTime } from '@/utils/format';

const STATUS_TONE: Record<IssueStatus, Tone> = { OPEN: 'danger', ACKNOWLEDGED: 'warning', RESOLVED: 'success' };
const STATUS_ICON: Record<IssueStatus, string> = { OPEN: 'alert-circle-outline', ACKNOWLEDGED: 'eye-check-outline', RESOLVED: 'check-circle-outline' };

export interface IssueRowProps {
  issue: IssueReport;
  stationName?: string;
  connectorLabel?: string;
  /** Hide actions & description (dashboard preview). */
  compact?: boolean;
  onPress?: () => void;
  onChangeStatus?: (status: IssueStatus) => void;
  /** Status currently being applied (shows a spinner on that action). */
  pendingStatus?: IssueStatus | null;
}

export const IssueRow = React.memo(function IssueRow({ issue, stationName, connectorLabel, compact, onPress, onChangeStatus, pendingStatus }: IssueRowProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const meta = ISSUE_CATEGORY_META[issue.category];
  const category = enums.issueCategory(issue.category);
  const tone = STATUS_TONE[issue.status];
  const statusLabel = tr(`issues.status.${issue.status}`);
  const age = formatRelativeTime(issue.createdAt);

  return (
    <Card
      padding="md"
      onPress={onPress}
      testID={`issue-${issue.id}`}
      accessibilityLabel={onPress ? `${category}. ${stationName ?? ''}. ${statusLabel}. ${age}` : undefined}
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: t.radii.md,
            backgroundColor: t.colors.toneBg[tone],
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={meta.icon} size={22} color={t.colors.toneFg[tone]} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm }}>
            <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
              {category}
            </Text>
            <Badge label={statusLabel} tone={tone} icon={STATUS_ICON[issue.status]} size="sm" />
          </View>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {[stationName ?? tr('issues.unknownStation'), connectorLabel].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="caption" color="textSubtle">
            {age}
          </Text>
          {!compact && issue.description ? (
            <Text variant="callout" style={{ marginTop: t.spacing.xs }}>
              “{issue.description}”
            </Text>
          ) : null}
        </View>
      </View>
      {!compact && onChangeStatus && issue.status !== 'RESOLVED' ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.md, justifyContent: 'flex-end' }}>
          {issue.status === 'OPEN' ? (
            <Button
              size="sm"
              variant="outline"
              title={tr('issues.acknowledge')}
              leftIcon="eye-check-outline"
              loading={pendingStatus === 'ACKNOWLEDGED'}
              disabled={!!pendingStatus}
              onPress={() => onChangeStatus('ACKNOWLEDGED')}
              accessibilityLabel={tr('issues.acknowledgeA11y', { category })}
            />
          ) : null}
          <Button
            size="sm"
            variant="tonal"
            title={tr('issues.resolve')}
            leftIcon="check"
            loading={pendingStatus === 'RESOLVED'}
            disabled={!!pendingStatus}
            onPress={() => onChangeStatus('RESOLVED')}
            accessibilityLabel={tr('issues.resolveA11y', { category })}
          />
        </View>
      ) : null}
    </Card>
  );
});
