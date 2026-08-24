import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useThemeModeControl } from '@/hooks/use-theme-mode';
import { usePendingOps } from '@/services/sync';
import { supabase } from '../../../lib/supabase';

const MODES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { mode, setMode } = useThemeModeControl();
  const pending = usePendingOps();
  const { session } = useAuth();

  return (
    <Screen>
      <ThemedText type="subtitle">Settings</ThemedText>

      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        APPEARANCE
      </ThemedText>
      <View style={styles.modeRow}>
        {MODES.map((m) => {
          const active = m.value === mode;
          return (
            <Pressable key={m.value} style={styles.modeFlex} onPress={() => setMode(m.value)}>
              <ThemedView
                type="backgroundElement"
                style={[styles.modeChip, active && { backgroundColor: theme.primary }]}>
                <Ionicons
                  name={m.value === 'light' ? 'sunny-outline' : m.value === 'dark' ? 'moon-outline' : 'contrast-outline'}
                  size={15}
                  color={active ? '#FFFFFF' : theme.textSecondary}
                />
                <ThemedText
                  type="smallBold"
                  style={{ color: active ? '#FFFFFF' : theme.text }}>
                  {m.label}
                </ThemedText>
              </ThemedView>
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        ACCOUNT
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        <Row label="Signed in as" value={session?.user.email ?? 'Unknown account'} />
        <Pressable onPress={() => void supabase.auth.signOut()}>
          <ThemedText themeColor="primary" type="smallBold">Sign out</ThemedText>
        </Pressable>
      </ThemedView>

      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        DATA & SYNCHRONIZATION
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        <Row
          label="Sync status"
          value={pending > 0 ? `${pending} change(s) queued` : 'All changes synced'}
        />
        <Row label="Offline scoring" value="Enabled — deliveries are saved on device first" />
        <Row label="Realtime" value="Supabase Realtime (live match updates)" />
      </ThemedView>

      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        ABOUT
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        <Row label="App" value="Fearless Falcons ScorePad 1.0.0" />
        <Pressable onPress={() => router.push('/rankings')}>
          <Row label="Rankings" value="Transparent points model →" />
        </Pressable>
        <Row label="Privacy" value="Only public match data is stored. No tracking." />
      </ThemedView>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText>{label}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.rowValue}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    letterSpacing: 0.8,
    marginTop: Spacing.two,
  },
  modeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modeFlex: {
    flex: 1,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one * 2,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
  },
  card: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two + 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
  },
  rowValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
