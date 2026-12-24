import { useLocalSearchParams } from 'expo-router';

import { AdminVendorDetailScreen } from '@/features/admin/AdminVendorDetailScreen';

export default function AdminVendorRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AdminVendorDetailScreen id={id} />;
}
