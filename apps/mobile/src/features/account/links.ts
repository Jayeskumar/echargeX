import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import i18n from '@/i18n';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';

/** Open an https URL in the in-app browser (SFSafariViewController / Custom Tabs), falling back to the system browser. */
export async function openInAppBrowser(url: string, toolbarColor?: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url, { toolbarColor, enableBarCollapsing: true, showTitle: true });
  } catch (e) {
    logger.warn('links', 'In-app browser failed; trying system browser', e);
    try {
      await Linking.openURL(url);
    } catch (err) {
      logger.error('links', 'Unable to open URL', err);
      toast.error(i18n.t('account:links.openFailed'));
    }
  }
}

/** Compose an e-mail. If no mail app is available the address is copied to the clipboard instead. */
export async function openSupportEmail(email: string, subject?: string, body?: string): Promise<void> {
  const query = [subject ? `subject=${encodeURIComponent(subject)}` : null, body ? `body=${encodeURIComponent(body)}` : null]
    .filter(Boolean)
    .join('&');
  const url = `mailto:${email}${query ? `?${query}` : ''}`;
  try {
    await Linking.openURL(url);
  } catch (e) {
    logger.warn('links', 'No mail client available', e);
    await Clipboard.setStringAsync(email).catch(() => undefined);
    toast.info(i18n.t('account:links.mailCopied', { email }));
  }
}
