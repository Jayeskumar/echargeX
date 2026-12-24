// STUB — implemented by the data-layer workstream (on-device demo backend).
import { ApiError } from '../errors';
import type { AuthBridge, EChargeXApi } from '../types';

export function createMockApi(_bridge: AuthBridge): EChargeXApi {
  const notImplemented = (): never => {
    throw new ApiError('INTERNAL', 'Mock API not implemented yet');
  };
  return new Proxy({ mode: 'mock' } as EChargeXApi, {
    get: (target, prop) => (prop === 'mode' ? target.mode : new Proxy({}, { get: () => notImplemented })),
  });
}
