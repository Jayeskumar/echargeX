import { env } from '@/config/env';
import { logger } from '@/services/logger';
import { useSessionStore } from '@/stores/session';

import { createHttpApi } from './http';
import { createMockApi } from './mock';
import type { AuthBridge, EChargeXApi } from './types';

const bridge: AuthBridge = {
  getAccessToken: () => useSessionStore.getState().tokens?.accessToken ?? null,
  getRefreshToken: () => useSessionStore.getState().tokens?.refreshToken ?? null,
  onTokensRefreshed: (tokens) => useSessionStore.getState().setTokens(tokens),
  onSessionExpired: () => {
    logger.warn('auth', 'Session expired — signing out');
    useSessionStore.getState().clear();
  },
};

let instance: EChargeXApi | null = null;

export function getApi(): EChargeXApi {
  if (!instance) {
    instance =
      env.apiMode === 'http'
        ? createHttpApi({ baseUrl: env.apiBaseUrl, bridge })
        : createMockApi(bridge);
    logger.info('api', `API client initialised in ${instance.mode} mode`);
  }
  return instance;
}

/** Test hook: inject a fake implementation. */
export function setApiForTesting(api: EChargeXApi | null): void {
  instance = api;
}

export { bridge as authBridge };
