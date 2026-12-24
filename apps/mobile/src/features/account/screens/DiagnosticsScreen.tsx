import * as Application from 'expo-application';
import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';
import { router, Stack } from 'expo-router';
import i18n from 'i18next';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, ListItem, ListSection, Text } from '@/components/ui';
import { env } from '@/config/env';
import { haptics } from '@/services/haptics';
import { logger, type LogEntry } from '@/services/logger';
import { usePreferencesStore } from '@/stores/preferences';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { confirm } from '../confirm';
import { buildDiagnosticsReport, formatLogEntry } from '../diagnostics';

export default function DiagnosticsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation('account');
  const resetOnboarding = usePreferencesStore((s) => s.resetOnboarding);
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const role = useSessionStore((s) => s.user?.role ?? 'GUEST');
  const [entries, setEntries] = useState<readonly LogEntry[]>(() => logger.entries());

  const newestFirst = useMemo(() => [...entries].reverse(), [entries]);

  const info = useMemo(
    () => [
      { label: tr('diagnostics.info.version'), value: `${env.appVersion} (${Application.nativeBuildVersion ?? '–'})` },
      { label: tr('diagnostics.info.variant'), value: env.variant },
      { label: tr('diagnostics.info.apiMode'), value: env.apiMode === 'mock' ? tr('diagnostics.info.apiModeMock') : 'http' },
      { label: tr('diagnostics.info.baseUrl'), value: env.apiMode === 'http' ? env.apiBaseUrl : tr('diagnostics.info.onDevice') },
      { label: tr('diagnostics.info.mapStyle'), value: env.mapStyleUrl },
      { label: tr('diagnostics.info.platform'), value: `${Platform.OS} ${String(Platform.Version)}` },
      { label: tr('diagnostics.info.device'), value: [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || '–' },
      { label: tr('diagnostics.info.appId'), value: Application.applicationId ?? '–' },
      { label: tr('diagnostics.info.language'), value: i18n.language },
      { label: tr('diagnostics.info.theme'), value: `${themeMode} → ${t.scheme}` },
      { label: tr('diagnostics.info.role'), value: role },
    ],
    [tr, themeMode, t.scheme, role],
  );

  const copy = useCallback(
    async (text: string, message: string) => {
      try {
        await Clipboard.setStringAsync(text);
        haptics.success();
        toast.success(message);
      } catch (e) {
        logger.warn('diagnostics', 'Clipboard write failed', e);
        toast.error(tr('diagnostics.copyFailed'));
      }
    },
    [tr],
  );

  const onResetOnboarding = async () => {
    const ok = await confirm({
      title: tr('diagnostics.resetOnboardingTitle'),
      message: tr('diagnostics.resetOnboardingMessage'),
      confirmLabel: tr('diagnostics.resetOnboarding'),
      cancelLabel: tr('common:actions.cancel'),
    });
    if (!ok) return;
    resetOnboarding();
    router.replace('/');
  };

  const header = (
    <View style={{ gap: t.spacing.xl, paddingBottom: t.spacing.md }}>
      <ListSection title={tr('diagnostics.environment')}>
        {info.map((i) => (
          <View
            key={i.label}
            accessible
            accessibilityLabel={`${i.label}: ${i.value}`}
            style={{ flexDirection: 'row', gap: t.spacing.md, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, minHeight: t.layout.minTouchTarget, alignItems: 'center' }}
          >
            <Text variant="callout" color="textMuted" style={{ width: '38%' }}>
              {i.label}
            </Text>
            <Text variant="mono" selectable style={{ flex: 1 }}>
              {i.value}
            </Text>
          </View>
        ))}
      </ListSection>

      <View style={{ flexDirection: 'row', gap: t.spacing.sm, flexWrap: 'wrap' }}>
        <Button
          title={tr('diagnostics.copyReport')}
          leftIcon="content-copy"
          variant="tonal"
          size="sm"
          onPress={() => copy(buildDiagnosticsReport(info, logger.entries()), tr('diagnostics.reportCopied'))}
          testID="diagnostics-copy"
        />
        <Button title={tr('diagnostics.refresh')} leftIcon="refresh" variant="outline" size="sm" onPress={() => setEntries(logger.entries())} />
        <Button
          title={tr('diagnostics.clearLogs')}
          leftIcon="delete-sweep-outline"
          variant="outline"
          size="sm"
          onPress={() => {
            logger.clear();
            setEntries([]);
          }}
        />
      </View>

      <ListSection>
        <ListItem icon="restart" title={tr('diagnostics.resetOnboarding')} subtitle={tr('diagnostics.resetOnboardingHint')} onPress={onResetOnboarding} chevron={false} testID="diagnostics-reset-onboarding" />
      </ListSection>

      <Text variant="overline" color="textMuted" style={{ paddingHorizontal: t.spacing.xs }}>
        {tr('diagnostics.logsTitle', { count: entries.length })}
      </Text>
    </View>
  );

  const levelColor = (level: LogEntry['level']) =>
    level === 'error' ? t.colors.danger : level === 'warn' ? t.colors.warning : level === 'info' ? t.colors.info : t.colors.textMuted;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }} testID="diagnostics-screen">
      <Stack.Screen options={{ title: tr('diagnostics.title') }} />
      <FlatList
        data={newestFirst}
        keyExtractor={(e, i) => `${e.ts}-${i}`}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyState icon="text-box-search-outline" title={tr('diagnostics.noLogs')} />}
        contentContainerStyle={{
          padding: t.layout.screenPadding,
          paddingBottom: insets.bottom + t.spacing.xxl,
          width: '100%',
          maxWidth: t.layout.maxContentWidth,
          alignSelf: 'center',
        }}
        initialNumToRender={30}
        renderItem={({ item }) => {
          const line = formatLogEntry(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={line}
              accessibilityHint={tr('diagnostics.copyLineHint')}
              onLongPress={() => copy(line, tr('common:actions.copied'))}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <Card padding="sm" elevation={0} style={{ marginBottom: t.spacing.xs, borderLeftWidth: 3, borderLeftColor: levelColor(item.level) }}>
                <Text variant="mono" selectable>
                  {line}
                </Text>
              </Card>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
