import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface PendingSyncBadgeProps {
  pendingCount: number;
  isOnline: boolean;
  isSyncing: boolean;
  onSyncPress: () => void;
}

export function PendingSyncBadge({
  pendingCount,
  isOnline,
  isSyncing,
  onSyncPress,
}: PendingSyncBadgeProps) {
  if (pendingCount === 0 && isOnline) {
    return (
      <View style={[styles.badge, styles.onlineBadge]}>
        <Text style={styles.onlineText}>Online</Text>
      </View>
    );
  }

  if (pendingCount > 0) {
    return (
      <TouchableOpacity
        onPress={onSyncPress}
        disabled={!isOnline || isSyncing}
        style={[styles.badge, styles.pendingBadge]}
      >
        <Text style={styles.pendingText}>
          {isSyncing ? 'Syncing...' : `Pending Sync: ${pendingCount}`}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.badge, styles.offlineBadge]}>
      <Text style={styles.offlineText}>Offline</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  onlineBadge: {
    backgroundColor: '#DCFCE7',
  },
  onlineText: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '700',
  },
  pendingBadge: {
    backgroundColor: '#FFEDD5',
    borderWidth: 1,
    borderColor: '#F97316',
  },
  pendingText: {
    color: '#C2410C',
    fontSize: 12,
    fontWeight: '700',
  },
  offlineBadge: {
    backgroundColor: '#FEE2E2',
  },
  offlineText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '700',
  },
});
