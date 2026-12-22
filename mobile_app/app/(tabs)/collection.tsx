import { Redirect } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { StaffCollectionScreen } from '../../src/screens/StaffCollectionScreen';

export default function CollectionRoute() {
  const { hasRole, hasPermission } = useAuth();

  if (!hasRole(['admin', 'staff']) || !hasPermission('customers.view')) {
    return <Redirect href="/(tabs)/billing" />;
  }

  return <StaffCollectionScreen />;
}
