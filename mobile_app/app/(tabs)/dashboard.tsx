import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../../src/hooks/useAuth';
import { AdminDashboardScreen } from '../../src/screens/AdminDashboardScreen';

export default function DashboardRoute() {
  const { user, logout } = useAuth();

  if (user?.role !== 'admin') {
    return (
      <View style={styles.noticeContainer}>
        <Text style={styles.noticeTitle}>Chartered Accountant Account</Text>
        <Text style={styles.noticeText}>
          Please use the Khata Setu Web Portal for GSTR-1/2B/3B downloads, Balance Sheet, and Journal Vouchers.
        </Text>
        <TouchableOpacity onPress={() => void logout()} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <AdminDashboardScreen />;
}

const styles = StyleSheet.create({
  noticeContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  noticeTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  noticeText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
  },
  logoutButton: {
    backgroundColor: '#4F46E5',
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  logoutText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
