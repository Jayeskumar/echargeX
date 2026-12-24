import { usePreferencesStore } from '@/stores/preferences';
import { useSessionStore } from '@/stores/session';

import { getPrimaryVehicle } from './vehicleForm';

/**
 * Keep driver filter defaults ("Fits my vehicle") in step with the primary vehicle.
 * Call after any vehicle mutation has refreshed the session user.
 */
export function syncPreferredConnectors(): void {
  const primary = getPrimaryVehicle(useSessionStore.getState().user);
  if (primary && primary.connectorTypes.length > 0) {
    usePreferencesStore.getState().setPreferredConnectorTypes([...primary.connectorTypes]);
  }
}
