import { useLocalSearchParams } from 'expo-router';

import { ManageStationScreen } from '@/features/vendor/manage/ManageStationScreen';

export default function ManageStationRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ManageStationScreen id={id} />;
}
