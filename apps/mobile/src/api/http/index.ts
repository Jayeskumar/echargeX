// STUB — implemented by the data-layer workstream (REST client for apps/api).
import { ApiError } from '../errors';
import type { AuthBridge, EChargeXApi } from '../types';

export interface HttpApiOptions {
  baseUrl: string;
  bridge: AuthBridge;
  timeoutMs?: number;
}

export function createHttpApi(_opts: HttpApiOptions): EChargeXApi {
  const notImplemented = (): never => {
    throw new ApiError('INTERNAL', 'HTTP API not implemented yet');
  };
  return new Proxy({ mode: 'http' } as EChargeXApi, {
    get: (target, prop) => (prop === 'mode' ? target.mode : new Proxy({}, { get: () => notImplemented })),
  });
}
