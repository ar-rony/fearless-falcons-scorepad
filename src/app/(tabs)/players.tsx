import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { PlayerFormSheet, type PlayerDraft } from '@/components/forms/player-form-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAsyncData } from '@/hooks/use-async-data';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

const PAGE_SIZE = 50;

export default function PlayersScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [page, setPage] = useState(0);
  const { data, loading, error, refresh } = useAsyncData(
    () => db.listPlayers(0, (page + 1) * PAGE_SIZE),
    [page],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [data, search]);

  const createPlayer = async (draft: PlayerDraft) => {
    try {
      return await db.createPlayer(draft);
    } catch {
      return null;
    }
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <ThemedText type="subtitle">Players</ThemedText>
        <Pressable onPress={() => setFormVisible(true)}>
          <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.addButton}>
            <Ionicons name="person-add-outline" size={16} color={theme.onPrimary} />
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              Add
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search players"
        placeholderTextColor={theme.textSecondary}
        style={[styles.search, { backgroundColor: theme.backgroundElement, color: theme.text }]}
      />

      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <EmptyState
          icon="📡"
          title="Couldn't load players"
          message={describeError(error)}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="🧑‍🏏"
          title="No players yet"
          message="Add your first player to start building squads."
          actionLabel="Add player"
          onAction={() => setFormVisible(true)}
        />
      ) : (
        <>
          {filtered.map((player) => (
            <Pressable key={player.id} onPress={() => router.push(`/player/${player.id}`)}>
              <ThemedView type="backgroundElement" style={styles.playerRow}>
                <ThemedView
                  lightColor={theme.primarySoft}
                  darkColor={theme.primarySoft}
                  style={styles.avatar}>
                  <ThemedText type="smallBold" themeColor="primary">
                    {initials(player.name)}
                  </ThemedText>
                </ThemedView>
                <View style={styles.playerInfo}>
                  <ThemedText numberOfLines={1}>{player.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {roleLabel(player.role)} · {player.batting_style === 'right' ? 'RHB' : 'LHB'}
                    {player.bowling_style !== 'none'
                      ? ` · ${player.bowling_style === 'pace' ? 'Pace' : 'Spin'}`
                      : ''}
                  </ThemedText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </ThemedView>
            </Pressable>
          ))}
          {(data?.length ?? 0) >= (page + 1) * PAGE_SIZE ? (
            <Pressable onPress={() => setPage((p) => p + 1)}>
              <ThemedText type="smallBold" themeColor="primary" style={styles.more}>
                Load more players
              </ThemedText>
            </Pressable>
          ) : null}
        </>
      )}

      <PlayerFormSheet
        visible={formVisible}
        onClose={() => setFormVisible(false)}
        onSubmit={(draft) => createPlayer(draft)}
      />
    </Screen>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function roleLabel(role: string): string {
  switch (role) {
    case 'batter':
      return 'Batter';
    case 'bowler':
      return 'Bowler';
    case 'keeper':
      return 'Wicketkeeper';
    default:
      return 'All-rounder';
  }
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  search: {
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    padding: Spacing.two + 6,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerInfo: {
    flex: 1,
    gap: 1,
  },
  more: {
    textAlign: 'center',
    paddingVertical: Spacing.two,
  },
});
