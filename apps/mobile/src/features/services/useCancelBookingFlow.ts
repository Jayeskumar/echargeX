import type { ServiceBooking, UUID } from '@echargex/shared';
import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useCancelBooking } from '@/api/hooks';
import { formatMoneyMinor } from '@/features/wallet/money';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';

import { isRefundableCancel } from './BookingRow';

/**
 * Confirm-then-cancel for a driver's booking (Activity rows and booking details share it).
 * The alert spells out the refund rule: full refund more than 2 h before the slot, none after.
 */
export function useCancelBookingFlow(): {
  confirmCancel: (b: ServiceBooking) => void;
  cancellingId: UUID | undefined;
} {
  const { t: tr } = useTranslation('driver');
  const { mutate, isPending, variables } = useCancelBooking();
  const confirmCancel = useCallback(
    (b: ServiceBooking) => {
      const amount = formatMoneyMinor(b.amountMinor, b.currency);
      Alert.alert(
        tr('activity.cancelTitle'),
        isRefundableCancel(b) ? tr('activity.cancelRefund', { amount }) : tr('activity.cancelNoRefund'),
        [
          { text: tr('activity.keepBooking'), style: 'cancel' },
          {
            text: tr('activity.cancelBooking'),
            style: 'destructive',
            onPress: () =>
              mutate(b.id, {
                onSuccess: (res) => {
                  haptics.success();
                  const refunded =
                    res.paymentStatus === 'REFUNDED'
                      ? formatMoneyMinor(res.refundedMinor ?? res.amountMinor, res.currency)
                      : null;
                  toast.success(
                    refunded
                      ? tr('activity.cancelledRefunded', { amount: refunded })
                      : tr('activity.cancelled'),
                  );
                },
                onError: (e) => {
                  haptics.error();
                  logger.warn('services', 'Cancel booking failed', e);
                  toast.error(getErrorMessage(e));
                },
              }),
          },
        ],
      );
    },
    [mutate, tr],
  );
  return { confirmCancel, cancellingId: isPending ? variables : undefined };
}
