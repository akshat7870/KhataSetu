import { Redirect } from 'expo-router';
import { LoadingScreen } from '../src/components/LoadingScreen';
import { useAuth } from '../src/hooks/useAuth';

export default function IndexRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen message="Securing your workspace..." />;
  }

  if (!isAuthenticated || !user) {
    return <Redirect href="/login" />;
  }

  if (user.role === 'staff') {
    return <Redirect href="/(tabs)/billing" />;
  }

  return <Redirect href="/(tabs)/dashboard" />;
}
