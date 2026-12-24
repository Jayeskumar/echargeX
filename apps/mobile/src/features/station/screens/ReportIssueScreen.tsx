import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useReportIssue, useStation } from '@/api/hooks';
import { IconButton, LoadingState, Screen, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { ReportIssueForm } from '../ReportIssueForm';
import { toCreateIssueRequest, type IssueFormValues } from '../schemas';

/** Modal "Report a problem" flow — routed to the station's operator. */
export default function ReportIssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const station = useStation(id);
  const report = useReportIssue(id);

  const onSubmit = async (values: IssueFormValues) => {
    try {
      const req = toCreateIssueRequest(values);
      await report.mutateAsync(req);
      analytics.track('issue_report_submitted', {
        station_id: id,
        category: req.category,
        has_connector: !!req.connectorId,
        has_description: !!req.description,
      });
      haptics.success();
      toast.success(tr('report.submitted'));
      router.back();
    } catch (e) {
      logger.warn('report', 'Submit failed', e);
      haptics.error();
      toast.error(`${tr('report.failed')}. ${getErrorMessage(e)}`);
    }
  };

  return (
    <Screen edges={['bottom']} keyboardAvoiding testID="report-issue-screen">
      <Stack.Screen
        options={{
          presentation: 'modal',
          headerShown: true,
          title: tr('report.title'),
          headerLeft: () => <IconButton icon="close" accessibilityLabel={tr('report.close')} onPress={() => router.back()} />,
        }}
      />
      {station.isPending ? (
        <LoadingState />
      ) : (
        <>
          {station.data ? (
            <Text variant="callout" color="textMuted" style={{ marginBottom: t.spacing.lg }} numberOfLines={2}>
              {station.data.name} · {station.data.vendorName}
            </Text>
          ) : null}
          <ReportIssueForm connectors={station.data?.connectors ?? []} onSubmit={onSubmit} submitting={report.isPending} />
        </>
      )}
    </Screen>
  );
}
