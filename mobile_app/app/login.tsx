import { Redirect } from 'expo-router';
import { useAuth } from '../src/hooks/useAuth';
import { LoginScreen } from '../src/screens/LoginScreen';

export default function LoginRoute() {
  const { isAuthenticated, user } = useAuth();

  if (isAuthenticated && user) {
    return <Redirect href={user.role === 'staff' ? '/(tabs)/billing' : '/(tabs)/dashboard'} />;
  }

  return <LoginScreen />;
}
