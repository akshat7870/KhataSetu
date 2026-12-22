import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/hooks/useAuth';
import { DialogProvider } from '../src/hooks/useDialog';
import { OfflineSyncProvider } from '../src/hooks/useOfflineSync';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DialogProvider>
        <AuthProvider>
          <OfflineSyncProvider>
            <StatusBar style="dark" />
            <Slot />
          </OfflineSyncProvider>
        </AuthProvider>
      </DialogProvider>
    </SafeAreaProvider>
  );
}
