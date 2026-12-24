import { DEMO_PASSWORD, type UserRole } from '@echargex/shared';

export { DEMO_PASSWORD };

/** Demo accounts seeded by the on-device mock backend and the API seed (see AGENTS.md). */

export interface DemoAccount {
  role: UserRole;
  email: string;
  password: string;
  /** i18n key (auth namespace) for the role label. */
  labelKey: string;
  icon: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { role: 'DRIVER', email: 'driver@echargex.demo', password: DEMO_PASSWORD, labelKey: 'demo.driver', icon: 'car-electric' },
  { role: 'VENDOR_ADMIN', email: 'vendor@echargex.demo', password: DEMO_PASSWORD, labelKey: 'demo.vendor', icon: 'ev-station' },
  { role: 'PLATFORM_ADMIN', email: 'admin@echargex.demo', password: DEMO_PASSWORD, labelKey: 'demo.admin', icon: 'shield-account' },
];
