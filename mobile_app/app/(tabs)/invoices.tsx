import { Redirect } from 'expo-router';
import { useAuth } from '../../src/hooks/useAuth';
import { InvoicesScreen } from '../../src/screens/InvoicesScreen';

export default function InvoicesRoute() {
  const { hasRole, hasPermission } = useAuth();

  if (!hasRole(['admin', 'staff']) || !hasPermission('invoices.view')) {
    return <Redirect href="/(tabs)/billing" />;
  }

  return <InvoicesScreen />;
}
