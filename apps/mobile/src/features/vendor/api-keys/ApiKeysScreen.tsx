import { API_KEY_SCOPES, type ApiKey, type ApiKeyScope, type CreatedApiKey } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { getErrorMessage } from '@/api/errors';
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '@/api/hooks/vendor';
import { Badge, Banner, Button, Card, EmptyState, ErrorState, FormTextField, Icon, IconButton, Screen, SectionHeader, SkeletonListItem, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

import { ChoiceChips } from '../components/FormBits';
import { INTEGRATION_API_BASE } from '../constants';
import { useVendorAccess } from '../useVendorAccess';
import { vmsg } from '../validation';

export const apiKeySchema = z.object({
  label: z.string().trim().min(3, vmsg('minChars', { min: 3 })).max(40, vmsg('tooLong', { max: 40 })),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1, vmsg('scopesRequired')),
});
type ApiKeyForm = z.infer<typeof apiKeySchema>;

export function curlExample(apiKey: string, evseId = 'IN*ECX*E1001*1'): string {
  return [
    `curl -X PUT "${INTEGRATION_API_BASE}/integrations/connectors/${encodeURIComponent(evseId)}/status" \\`,
    `  -H "X-API-Key: ${apiKey}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"status":"OCCUPIED"}'`,
  ].join('\n');
}

async function copyToClipboard(text: string, message: string) {
  try {
    await Clipboard.setStringAsync(text);
    haptics.success();
    toast.success(message);
  } catch (e) {
    logger.warn('vendor', 'Clipboard failed', e);
    toast.error(getErrorMessage(e));
  }
}

function CodeBlock({ code, onCopy, copyLabel, testID }: { code: string; onCopy: () => void; copyLabel: string; testID?: string }) {
  const t = useTheme();
  return (
    <View testID={testID} style={{ backgroundColor: t.colors.surfaceAlt, borderRadius: t.radii.md, borderWidth: 1, borderColor: t.colors.border, paddingRight: t.layout.minTouchTarget }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: t.spacing.md }}>
        <Text variant="mono" selectable>
          {code}
        </Text>
      </ScrollView>
      <View style={{ position: 'absolute', top: 0, right: 0 }}>
        <IconButton icon="content-copy" size={18} accessibilityLabel={copyLabel} onPress={onCopy} />
      </View>
    </View>
  );
}

const ApiKeyRow = React.memo(function ApiKeyRow({ apiKey, onRevoke, revoking }: { apiKey: ApiKey; onRevoke: (k: ApiKey) => void; revoking: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const revoked = !!apiKey.revokedAt;
  return (
    <Card padding="md" testID={`api-key-${apiKey.id}`} style={revoked ? { opacity: 0.7 } : undefined}>
      <View style={{ gap: t.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <Icon name={revoked ? 'key-remove' : 'key-variant'} size={20} color={revoked ? 'textSubtle' : 'primary'} />
          <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
            {apiKey.label}
          </Text>
          <Badge size="sm" tone={revoked ? 'danger' : 'success'} label={revoked ? tr('apiKeys.revoked') : tr('apiKeys.active')} />
        </View>
        <Text variant="mono" color="textMuted" selectable>
          {apiKey.prefix}••••••••
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
          {apiKey.scopes.map((s) => (
            <Badge key={s} size="sm" tone="info" label={s} />
          ))}
        </View>
        <Text variant="caption" color="textMuted">
          {tr('apiKeys.created', { when: formatRelativeTime(apiKey.createdAt) })} ·{' '}
          {apiKey.lastUsedAt ? tr('apiKeys.lastUsed', { when: formatRelativeTime(apiKey.lastUsedAt) }) : tr('apiKeys.neverUsed')}
          {apiKey.revokedAt ? ` · ${tr('apiKeys.revokedAt', { when: formatRelativeTime(apiKey.revokedAt) })}` : ''}
        </Text>
        {!revoked ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon="cancel"
            title={tr('apiKeys.revoke')}
            loading={revoking}
            onPress={() => onRevoke(apiKey)}
            style={{ alignSelf: 'flex-end' }}
            accessibilityLabel={tr('apiKeys.revokeA11y', { label: apiKey.label })}
            testID={`api-key-revoke-${apiKey.id}`}
          />
        ) : null}
      </View>
    </Card>
  );
});

export function ApiKeysScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const keys = useApiKeys();
  const revoke = useRevokeApiKey();
  const access = useVendorAccess();
  const [createOpen, setCreateOpen] = useState(false);
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const onRevoke = (k: ApiKey) =>
    Alert.alert(tr('apiKeys.revokeTitle', { label: k.label }), tr('apiKeys.revokeBody'), [
      { text: tr('manage.cancel'), style: 'cancel' },
      {
        text: tr('apiKeys.revoke'),
        style: 'destructive',
        onPress: () => {
          setRevokingId(k.id);
          revoke.mutate(k.id, {
            onSuccess: () => {
              haptics.warning();
              analytics.track('vendor_api_key_revoked', { key_id: k.id });
              toast.success(tr('apiKeys.revokedToast'));
            },
            onError: (e) => toast.error(getErrorMessage(e)),
            onSettled: () => setRevokingId(null),
          });
        },
      },
    ]);

  const sorted = useMemo(
    () => [...(keys.data ?? [])].sort((a, b) => Number(!!a.revokedAt) - Number(!!b.revokedAt) || b.createdAt.localeCompare(a.createdAt)),
    [keys.data],
  );
  const activePrefix = sorted.find((k) => !k.revokedAt)?.prefix;
  const example = curlExample(activePrefix ? `${activePrefix}…` : 'ecx_live_XXXXXXXXXXXX');

  return (
    <Screen edges={['bottom']} refreshing={keys.isRefetching} onRefresh={() => keys.refetch()} testID="api-keys">
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <Card>
          <View style={{ gap: t.spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
              <Icon name="api" size={22} color="primary" />
              <Text variant="title" accessibilityRole="header">
                {tr('apiKeys.introTitle')}
              </Text>
            </View>
            <Text variant="callout" color="textMuted">
              {tr('apiKeys.introBody')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' }}>
              <Badge label="PUT" tone="info" />
              <Text variant="mono" selectable style={{ flexShrink: 1 }}>
                /v1/integrations/connectors/{'{evseId}'}/status
              </Text>
            </View>
            <Text variant="caption" color="textMuted">
              {tr('apiKeys.statusValues')}
            </Text>
            <CodeBlock testID="curl-example" code={example} copyLabel={tr('apiKeys.copyCurl')} onCopy={() => copyToClipboard(example, tr('apiKeys.curlCopied'))} />
            <Text variant="caption" color="textSubtle">
              {tr('apiKeys.ocpiNote')}
            </Text>
          </View>
        </Card>

        <View style={{ gap: t.spacing.md }}>
          <SectionHeader title={tr('apiKeys.listTitle')} subtitle={tr('apiKeys.listSubtitle')} />
          {!access.isApproved ? <Banner tone="warning" icon="shield-lock-outline" message={tr('apiKeys.notApproved')} /> : null}
          <Button title={tr('apiKeys.create')} leftIcon="plus" onPress={() => setCreateOpen(true)} disabled={!access.isApproved} testID="api-key-create" />
          {keys.isPending ? (
            <>
              <SkeletonListItem />
              <SkeletonListItem />
            </>
          ) : keys.isError ? (
            <ErrorState error={keys.error} onRetry={() => keys.refetch()} />
          ) : sorted.length === 0 ? (
            <EmptyState icon="key-outline" title={tr('apiKeys.emptyTitle')} message={tr('apiKeys.emptyBody')} />
          ) : (
            sorted.map((k) => <ApiKeyRow key={k.id} apiKey={k} onRevoke={onRevoke} revoking={revokingId === k.id} />)
          )}
        </View>
      </View>

      <CreateKeyModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(k) => {
          setCreateOpen(false);
          setCreated(k);
        }}
      />
      <SecretModal apiKey={created} onDone={() => setCreated(null)} />
    </Screen>
  );
}

function ModalShell({ visible, title, onClose, children, closeLabel }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode; closeLabel: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: t.colors.overlay }}>
          <ScrollView
            style={{ flexGrow: 0, maxHeight: '92%' }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              backgroundColor: t.colors.background,
              borderTopLeftRadius: t.radii.xl,
              borderTopRightRadius: t.radii.xl,
              paddingHorizontal: t.layout.screenPadding,
              paddingTop: t.spacing.lg,
              paddingBottom: Math.max(insets.bottom, t.spacing.lg),
              gap: t.spacing.lg,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <Text variant="h3" style={{ flex: 1 }} accessibilityRole="header">
                {title}
              </Text>
              <IconButton icon="close" accessibilityLabel={closeLabel} onPress={onClose} />
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CreateKeyModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (k: CreatedApiKey) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const create = useCreateApiKey();
  const [error, setError] = useState<string>();
  const { control, handleSubmit, reset } = useForm<ApiKeyForm>({
    resolver: zodResolver(apiKeySchema),
    defaultValues: { label: '', scopes: ['status:write', 'stations:read'] },
  });
  const close = () => {
    reset();
    setError(undefined);
    onClose();
  };
  const submit = (v: ApiKeyForm) => {
    setError(undefined);
    create.mutate(
      { label: v.label.trim(), scopes: v.scopes },
      {
        onSuccess: (k) => {
          haptics.success();
          analytics.track('vendor_api_key_created', { scopes: k.scopes.join(',') });
          reset();
          onCreated(k);
        },
        onError: (e) => {
          haptics.error();
          setError(getErrorMessage(e));
        },
      },
    );
  };
  return (
    <ModalShell visible={visible} title={tr('apiKeys.createTitle')} onClose={close} closeLabel={tr('apiKeys.close')}>
      {error ? <Banner tone="danger" icon="alert-circle-outline" message={error} /> : null}
      <FormTextField control={control} name="label" label={tr('apiKeys.label')} placeholder={tr('apiKeys.labelPlaceholder')} required testID="api-key-label" />
      <Controller
        control={control}
        name="scopes"
        render={({ field: { value, onChange }, fieldState }) => (
          <ChoiceChips<ApiKeyScope>
            label={tr('apiKeys.scopes')}
            value={value}
            onChange={(s) => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s])}
            options={API_KEY_SCOPES.map((s) => ({ value: s, label: s }))}
            error={fieldState.error?.message}
          />
        )}
      />
      <View style={{ gap: t.spacing.xs }}>
        {API_KEY_SCOPES.map((s) => (
          <Text key={s} variant="caption" color="textMuted">
            <Text variant="captionStrong">{s}</Text> — {tr(`apiKeys.scopeHelp.${s.replace(':', '_')}`)}
          </Text>
        ))}
      </View>
      <Button title={tr('apiKeys.generate')} leftIcon="key-plus" loading={create.isPending} onPress={() => void handleSubmit(submit)()} testID="api-key-generate" />
    </ModalShell>
  );
}

function SecretModal({ apiKey, onDone }: { apiKey: CreatedApiKey | null; onDone: () => void }) {
  const { t: tr } = useTranslation('vendor');
  const [copied, setCopied] = useState(false);
  const finish = () => {
    setCopied(false);
    onDone();
  };
  const done = () => {
    if (copied) {
      finish();
      return;
    }
    Alert.alert(tr('apiKeys.secretCloseTitle'), tr('apiKeys.secretCloseBody'), [
      { text: tr('apiKeys.goBack'), style: 'cancel' },
      { text: tr('apiKeys.secretCloseConfirm'), style: 'destructive', onPress: finish },
    ]);
  };
  const copySecret = () => {
    if (!apiKey) return;
    setCopied(true);
    copyToClipboard(apiKey.secret, tr('apiKeys.secretCopied'));
  };
  return (
    <ModalShell visible={!!apiKey} title={tr('apiKeys.secretTitle')} onClose={done} closeLabel={tr('apiKeys.close')}>
      <Banner tone="warning" icon="alert-outline" title={tr('apiKeys.secretWarningTitle')} message={tr('apiKeys.secretWarning')} />
      {apiKey ? (
        <>
          <Text variant="bodyStrong">{apiKey.label}</Text>
          <CodeBlock testID="api-key-secret" code={apiKey.secret} copyLabel={tr('apiKeys.copySecret')} onCopy={copySecret} />
          <Button title={copied ? tr('apiKeys.copiedButton') : tr('apiKeys.copySecret')} leftIcon={copied ? 'check' : 'content-copy'} variant="tonal" onPress={copySecret} testID="api-key-copy" />
        </>
      ) : null}
      <Button title={tr('apiKeys.secretDone')} onPress={done} testID="api-key-done" />
    </ModalShell>
  );
}
