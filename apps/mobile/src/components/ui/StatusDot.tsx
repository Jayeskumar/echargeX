import type { ConnectorStatus, StationAvailability } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

export function useStatusColor(status: ConnectorStatus | StationAvailability): string {
  const { colors } = useTheme();
  switch (status) {
    case 'AVAILABLE':
      return colors.status.available;
    case 'OCCUPIED':
    case 'RESERVED':
    case 'BUSY':
      return colors.status.busy;
    case 'OUT_OF_SERVICE':
    case 'OFFLINE':
      return colors.status.offline;
    default:
      return colors.status.unknown;
  }
}

export function StatusDot({ status, size = 10 }: { status: ConnectorStatus | StationAvailability; size?: number }) {
  const color = useStatusColor(status);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
    />
  );
}
