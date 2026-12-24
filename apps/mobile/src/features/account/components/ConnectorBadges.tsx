import { CONNECTOR_META, type ConnectorType } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';

import { Badge } from '@/components/ui';
import { useTheme } from '@/theme';

export function ConnectorBadges({ types }: { types: ConnectorType[] }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
      {types.map((c) => (
        <Badge key={c} label={CONNECTOR_META[c].short ?? CONNECTOR_META[c].label} icon={CONNECTOR_META[c].icon} tone="neutral" size="sm" />
      ))}
    </View>
  );
}
