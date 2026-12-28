import type { WalletTransaction } from '@echargex/shared';
import type { TFunction } from 'i18next';

/**
 * A transaction's title in the UI language. Backends write English descriptions shaped
 * "<Type> · <subject>" (e.g. "Charging · UB City", "Wallet top-up · UPI"); the type part is replaced
 * with the translated type and the subject (a station, service or payment method) is kept.
 * Service payments are "<service> · <partner>", names only, so they are shown as they are.
 * `typed` tells the row whether the title already names the type.
 */
export function transactionTitle(txn: WalletTransaction, t: TFunction): { title: string; typed: boolean } {
  const sep = txn.description.indexOf(' · ');
  if (txn.type === 'SERVICE_PAYMENT' || sep < 0) return { title: txn.description, typed: false };
  const rawSubject = txn.description.slice(sep + 3).trim();
  const subject = txn.type === 'TOP_UP' ? t(`wallet.method.${rawSubject}`, { defaultValue: rawSubject }) : rawSubject;
  return { title: `${t(`wallet.txnType.${txn.type}`)} · ${subject}`, typed: true };
}
