import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAsyncData } from '@/hooks/use-async-data';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

export default function TournamentsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [name, setName] = useState('');
  const [season, setSeason] = useState('');
  const [creating, setCreating] = useState(false);
  const { data, loading, error, refresh } = useAsyncData(() => db.listTournaments(), []);

  const create = async () => {
    if (name.trim().length < 3) return;
    setCreating(true);
    try {
      const created = await db.createTournament(name, season);
      setName('');
      setSeason('');
      router.push(`/tournaments/${created.id}`);
    } catch {
      // error surfaced via refresh
    } finally {
      setCreating(false);
      void refresh();
    }
  };

  return (
    <Screen>
      <ThemedText type="subtitle">Tournaments</ThemedText>

      <ThemedView type="backgroundElement" style={styles.createCard}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Tournament name"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text }]}
        />
        <TextInput
          value={season}
          onChangeText={setSeason}
          placeholder="Season (optional)"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, styles.seasonInput, { color: theme.text }]}
        />
        <Pressable onPress={() => void create()} disabled={creating || name.trim().length < 3}>
          <ThemedView
            lightColor={name.trim().length >= 3 ? theme.primary : theme.border}
            darkColor={name.trim().length >= 3 ? theme.primary : theme.border}
            style={styles.createButton}>
            <ThemedText
              style={{
                color: name.trim().length >= 3 ? theme.onPrimary : theme.textSecondary,
                fontWeight: '700',
              }}>
              {creating ? 'Creating…' : 'Create'}
            </ThemedText>
          </ThemedView>
        </Pressable>
      </ThemedView>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <EmptyState icon="📡" title="Couldn't load tournaments" message={describeError(error)} actionLabel="Retry" onAction={() => void refresh()} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon="🏆" title="No tournaments" message="Create one above to track fixtures and a points table." />
      ) : (
        (data ?? []).map((tournament) => (
          <Pressable key={tournament.id} onPress={() => router.push(`/tournaments/${tournament.id}`)}>
            <ThemedView type="backgroundElement" style={styles.row}>
              <Ionicons name="trophy-outline" size={18} color={theme.primary} />
              <ThemedText numberOfLines={1} style={styles.name}>
                {tournament.name}
                {tournament.season ? ` — ${tournament.season}` : ''}
              </ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </ThemedView>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  createCard: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: 'transparent',
    fontSize: 14,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
  },
  seasonInput: {
    maxWidth: 120,
  },
  createButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.small,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingVertical: Spacing.two + 4,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
});
