import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import { LoadingScreen } from '../../src/components/LoadingScreen';
import { useAuth } from '../../src/hooks/useAuth';

function resolveIconColor(color: unknown): string {
  return typeof color === 'string' ? color : '#4F46E5';
}

export default function TabsLayout() {
  const { user, isAuthenticated, isLoading, hasRole, hasPermission } = useAuth();

  if (isLoading) {
    return <LoadingScreen message="Loading your workspace..." />;
  }

  if (!isAuthenticated || !user) {
    return <Redirect href="/login" />;
  }

  const isAdmin = hasRole(['admin']);
  const isBillingRole = hasRole(['admin', 'staff']);
  const canViewInvoices = isBillingRole && hasPermission('invoices.view');
  const canViewInventory = isBillingRole && hasPermission('products.view');
  const canViewCustomers = isBillingRole && hasPermission('customers.view');

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#4F46E5',
        tabBarInactiveTintColor: '#64748B',
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          href: isAdmin ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="analytics-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="billing"
        options={{
          title: 'Billing',
          href: isBillingRole ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="receipt-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="invoices"
        options={{
          title: 'Invoices',
          href: canViewInvoices ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="document-text-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: 'Inventory',
          href: canViewInventory ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cube-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="collection"
        options={{
          title: 'Customers',
          href: canViewCustomers ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" size={size} color={resolveIconColor(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
