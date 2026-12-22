import { Redirect } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { InventoryScreen } from '../../src/screens/InventoryScreen';

export default function InventoryRoute() {
  const { hasRole, hasPermission } = useAuth();

  if (!hasRole(['admin', 'staff']) || !hasPermission('products.view')) {
    return <Redirect href="/(tabs)/billing" />;
  }

  return <InventoryScreen />;
}
