import { useLocalSearchParams } from 'expo-router';

import { StationFormScreen } from '@/features/vendor/station-form/StationFormScreen';

export default function EditStationRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <StationFormScreen stationId={id} />;
}
