import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePendingOps, type ConnectionStatus } from '@/services/sync';

/** LIVE / SYNCING / OFFLINE indicator with pending-op awareness. */
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const theme = useTheme();
  const pending = usePendingOps();

  const syncing = status === 'syncing' || pending > 0;
  const offline = status === 'offline' && pending === 0 ? false : status === 'offline';
  const color = offline ? theme.danger : syncing ? theme.warning : theme.success;
  const label = offline ? 'OFFLINE' : syncing ? 'SYNCING' : 'LIVE';

  return (
    <View style={[styles.pill, { backgroundColor: theme.backgroundSelected }]}>
      {syncing && !offline ? (
        <ActivityIndicator size="small" color={color} style={styles.spinner} />
      ) : (
        <View style={[styles.dot, { backgroundColor: color }]} />
      )}
      <ThemedText type="smallBold" style={{ color }}>
        {label}
        {pending > 0 ? ` · ${pending}` : ''}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  spinner: {
    marginRight: -2,
  },
});
