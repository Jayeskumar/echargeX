import type { WalletTransaction } from '@echargex/shared';
import type { Href } from 'expo-router';

/**
 * Where tapping a transaction leads: a service payment or refund opens its booking, a charging
 * payment opens the session receipt. Top-ups, rewards and reservation fees (whose session may still
 * be live) have no details screen.
 */
export function transactionHref(txn: WalletTransaction): Href | null {
  const ref = txn.reference;
  if (!ref) return null;
  if (ref.kind === 'BOOKING') return { pathname: '/bookings/[id]', params: { id: ref.id } };
  if (ref.kind === 'SESSION' && txn.type === 'CHARGING_PAYMENT') return { pathname: '/charge/receipt/[id]', params: { id: ref.id } };
  return null;
}
