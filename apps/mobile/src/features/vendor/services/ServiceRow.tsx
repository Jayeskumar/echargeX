import { PARTNER_CATEGORY_META, type PartnerService } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Card, Icon, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';
import { formatRating } from '@/utils/format';

import { formatMinor } from '../commerce/money';

export const ServiceRow = React.memo(function ServiceRow({ service, onPress }: { service: PartnerService; onPress: (id: string) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const meta = PARTNER_CATEGORY_META[service.category];
  const category = enums.partnerCategory(service.category);
  const price = formatMinor(service.priceMinor, service.currency);
  const status = service.isPublished ? tr('services.published') : tr('services.draft');
  return (
    <Card
      onPress={() => onPress(service.id)}
      testID={`service-row-${service.id}`}
      accessibilityLabel={tr('services.rowA11y', { title: service.title, category, price, status, area: service.serviceArea })}
      accessibilityHint={tr('services.rowHint')}
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: t.radii.md,
            backgroundColor: t.colors.category[service.category].soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={meta.icon} size={22} color={t.colors.category[service.category].accent} />
        </View>
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {service.title}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {category} · {service.serviceArea}
            {service.durationMinutes ? ` · ${tr('services.minutes', { count: service.durationMinutes })}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, marginTop: t.spacing.xs, flexWrap: 'wrap' }}>
            <Badge label={status} tone={service.isPublished ? 'success' : 'neutral'} icon={service.isPublished ? 'eye-outline' : 'pencil-outline'} size="sm" />
            {service.rating.count > 0 ? (
              <Text variant="caption" color="textMuted">
                ★ {formatRating(service.rating.average)} ({service.rating.count})
              </Text>
            ) : null}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text variant="title" tabular>
            {price}
          </Text>
          <Icon name="chevron-right" size={20} color="textSubtle" />
        </View>
      </View>
    </Card>
  );
});
