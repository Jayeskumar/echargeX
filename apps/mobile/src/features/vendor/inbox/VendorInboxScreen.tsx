import type { IssueReport, IssueStatus, Review } from '@echargex/shared';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorMessage } from '@/api/errors';
import { useReplyToReview, useUpdateIssue, useVendorIssues, useVendorReviews, useVendorStations } from '@/api/hooks/vendor';
import { EmptyState, ErrorState, SegmentedControl, SkeletonListItem, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { ChoiceChips } from '../components/FormBits';
import { IssueRow } from '../components/IssueRow';
import { ReviewCard } from '../components/ReviewCard';
import { buildStationLookup } from '../format';

type Tab = 'issues' | 'reviews';
type IssueFilter = 'ACTIVE' | IssueStatus | 'ALL';
type ReviewFilter = 'ALL' | 'UNREPLIED' | 'LOW';

const STATUS_RANK: Record<IssueStatus, number> = { OPEN: 0, ACKNOWLEDGED: 1, RESOLVED: 2 };

export function sortIssues(issues: IssueReport[]): IssueReport[] {
  return [...issues].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.createdAt.localeCompare(a.createdAt));
}

export function filterIssues(issues: IssueReport[], filter: IssueFilter): IssueReport[] {
  if (filter === 'ALL') return sortIssues(issues);
  if (filter === 'ACTIVE') return sortIssues(issues.filter((i) => i.status !== 'RESOLVED'));
  return sortIssues(issues.filter((i) => i.status === filter));
}

export function filterReviews(reviews: Review[], filter: ReviewFilter): Review[] {
  const sorted = [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (filter === 'UNREPLIED') return sorted.filter((r) => !r.vendorReply);
  if (filter === 'LOW') return sorted.filter((r) => r.rating <= 3);
  return sorted;
}

export function VendorInboxScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation('vendor');
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'reviews' ? 'reviews' : 'issues');
  // Follow deep-link changes (e.g. dashboard "See all" while the tab is mounted).
  const [lastParamTab, setLastParamTab] = useState(params.tab);
  if (lastParamTab !== params.tab) {
    setLastParamTab(params.tab);
    if (params.tab === 'reviews' || params.tab === 'issues') setTab(params.tab);
  }

  const issues = useVendorIssues();
  const reviews = useVendorReviews();
  const stations = useVendorStations();
  const lookup = useMemo(() => buildStationLookup(stations.data), [stations.data]);
  const activeCount = issues.data?.filter((i) => i.status !== 'RESOLVED').length ?? 0;
  const unrepliedCount = reviews.data?.filter((r) => !r.vendorReply).length ?? 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background, paddingTop: insets.top + t.spacing.lg }}>
      <View style={{ paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md, paddingBottom: t.spacing.md }}>
        <Text variant="h1" accessibilityRole="header">
          {tr('inbox.title')}
        </Text>
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'issues', label: activeCount > 0 ? `${tr('inbox.issues')} · ${activeCount}` : tr('inbox.issues'), icon: 'alert-circle-outline' },
            { value: 'reviews', label: unrepliedCount > 0 ? `${tr('inbox.reviews')} · ${unrepliedCount}` : tr('inbox.reviews'), icon: 'star-outline' },
          ]}
        />
      </View>
      {tab === 'issues' ? <IssuesList query={issues} lookup={lookup} /> : <ReviewsList query={reviews} lookup={lookup} />}
    </View>
  );
}

function IssuesList({ query, lookup }: { query: ReturnType<typeof useVendorIssues>; lookup: ReturnType<typeof buildStationLookup> }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const updateIssue = useUpdateIssue();
  const [filter, setFilter] = useState<IssueFilter>('ACTIVE');
  const [pending, setPending] = useState<{ id: string; status: IssueStatus } | null>(null);
  const data = useMemo(() => filterIssues(query.data ?? [], filter), [query.data, filter]);

  const onChangeStatus = useCallback(
    (issue: IssueReport, status: IssueStatus) => {
      setPending({ id: issue.id, status });
      updateIssue.mutate(
        { id: issue.id, status },
        {
          onSuccess: () => {
            haptics.success();
            toast.success(status === 'RESOLVED' ? tr('issues.resolvedToast') : tr('issues.acknowledgedToast'));
          },
          onError: (e) => {
            haptics.error();
            toast.error(getErrorMessage(e));
          },
          onSettled: () => setPending(null),
        },
      );
    },
    [updateIssue, tr],
  );

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  return (
    <FlatList
      data={data}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => (
        <IssueRow
          issue={item}
          stationName={lookup.stationName(item.stationId)}
          connectorLabel={lookup.connectorLabel(item)}
          onChangeStatus={(s) => onChangeStatus(item, s)}
          pendingStatus={pending?.id === item.id ? pending.status : null}
        />
      )}
      ListHeaderComponent={
        <View style={{ paddingBottom: t.spacing.md }}>
          <ChoiceChips<IssueFilter>
            scroll
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ACTIVE', label: tr('issues.filter.active') },
              { value: 'OPEN', label: tr('issues.status.OPEN') },
              { value: 'ACKNOWLEDGED', label: tr('issues.status.ACKNOWLEDGED') },
              { value: 'RESOLVED', label: tr('issues.status.RESOLVED') },
              { value: 'ALL', label: tr('issues.filter.all') },
            ]}
          />
        </View>
      }
      ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
      ListEmptyComponent={<EmptyState icon="check-all" title={tr('issues.emptyTitle')} message={tr('issues.emptyBody')} />}
      contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.xxxl, flexGrow: 1 }}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
      testID="inbox-issues"
    />
  );
}

function ReviewsList({ query, lookup }: { query: ReturnType<typeof useVendorReviews>; lookup: ReturnType<typeof buildStationLookup> }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const reply = useReplyToReview();
  const [filter, setFilter] = useState<ReviewFilter>('ALL');
  const data = useMemo(() => filterReviews(query.data ?? [], filter), [query.data, filter]);

  const onReply = useCallback(
    (review: Review, message: string) =>
      reply.mutateAsync({ reviewId: review.id, message }).then(
        (r) => {
          haptics.success();
          toast.success(tr('reviews.replied'));
          return r;
        },
        (e: unknown) => {
          haptics.error();
          toast.error(getErrorMessage(e));
          throw e;
        },
      ),
    [reply, tr],
  );

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  return (
    <FlatList
      data={data}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <ReviewCard review={item} stationName={lookup.stationName(item.stationId)} onReply={(m) => onReply(item, m)} />}
      ListHeaderComponent={
        <View style={{ paddingBottom: t.spacing.md }}>
          <ChoiceChips<ReviewFilter>
            scroll
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: tr('reviews.filter.all') },
              { value: 'UNREPLIED', label: tr('reviews.filter.unreplied') },
              { value: 'LOW', label: tr('reviews.filter.low') },
            ]}
          />
        </View>
      }
      ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
      ListEmptyComponent={<EmptyState icon="star-outline" title={tr('reviews.emptyTitle')} message={tr('reviews.emptyBody')} />}
      contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.xxxl, flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
      testID="inbox-reviews"
    />
  );
}

function ListSkeleton() {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: t.layout.screenPadding }}>
      {Array.from({ length: 4 }, (_, i) => (
        <SkeletonListItem key={i} />
      ))}
    </View>
  );
}
