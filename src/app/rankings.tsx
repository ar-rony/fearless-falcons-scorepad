import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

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
import {
  RANK_TABLES,
  computeRankingsWithMovement,
  type RankEntry,
  type RankTable,
} from '@/services/career';

const TABLE_LABELS: Record<RankTable, string> = {
  overall: 'Overall',
  batting: 'Batting',
  bowling: 'Bowling',
  all_rounder: 'All-Rounder',
};

interface RankingsData {
  players: Record<string, string>;
  tables: Record<RankTable, RankEntry[]>;
}

async function loadRankings(): Promise<RankingsData> {
  const window = await db.loadCareerWindow(60);
  const players: Record<string, string> = {};
  const tables = {} as Record<RankTable, RankEntry[]>;
  for (const table of RANK_TABLES) {
    const ranked = computeRankingsWithMovement(window, table);
    for (const entry of ranked) players[entry.playerId] ??= '';
    tables[table] = ranked;
  }
  const names = await db.listPlayerNames(Object.keys(players)).catch(() => ({}));
  return {
    players: { ...players, ...names },
    tables,
  };
}

export default function RankingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [table, setTable] = useState<RankTable>('overall');
  const { data, loading, error, refresh } = useAsyncData(loadRankings, []);

  return (
    <Screen>
      <ThemedText type="subtitle">Rankings</ThemedText>

      <View style={styles.tabs}>
        {RANK_TABLES.map((t) => {
          const active = t === table;
          return (
            <Pressable key={t} style={styles.tabFlex} onPress={() => setTable(t)}>
              <ThemedView
                type="backgroundElement"
                style={[styles.tabChip, active && { backgroundColor: theme.primary }]}>
                <ThemedText
                  type="smallBold"
                  style={{ color: active ? '#FFFFFF' : theme.textSecondary }}>
                  {TABLE_LABELS[t]}
                </ThemedText>
              </ThemedView>
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="small" themeColor="textSecondary">
        Points: runs + boundary bonuses · 20/wicket + economy bonus · catches & run-outs. Movement vs previous match.
      </ThemedText>

      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <EmptyState icon="📡" title="Couldn't load rankings" message={describeError(error)} actionLabel="Retry" onAction={() => void refresh()} />
      ) : (data?.tables[table].length ?? 0) === 0 ? (
        <EmptyState icon="🏆" title="No rankings yet" message="Complete matches to build the leaderboards." />
      ) : (
        (data?.tables[table] ?? []).map((entry) => (
          <Pressable key={entry.playerId} onPress={() => router.push(`/player/${entry.playerId}`)}>
            <ThemedView type="backgroundElement" style={styles.row}>
              <ThemedText
                type="default"
                themeColor={entry.rank === 1 ? 'primary' : 'text'}
                style={[styles.rank, entry.rank <= 3 && styles.topRank]}>
                #{entry.rank}
              </ThemedText>
              <ThemedText numberOfLines={1} style={styles.name}>
                {data?.players[entry.playerId] || 'Unknown'}
              </ThemedText>
              <ThemedText type="smallBold">{entry.points.toLocaleString()}</ThemedText>
              <Movement value={entry.movement} />
            </ThemedView>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

function Movement({ value }: { value: number }) {
  const theme = useTheme();
  if (value === 0) return <ThemedText type="small" themeColor="textSecondary">—</ThemedText>;
  return (
    <ThemedText type="smallBold" style={{ color: value > 0 ? theme.success : theme.danger, minWidth: 26 }}>
      {value > 0 ? `↑ ${value}` : `↓ ${Math.abs(value)}`}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    gap: 8,
  },
  tabFlex: {
    flex: 1,
  },
  tabChip: {
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three - 2,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rank: {
    fontWeight: '800',
    minWidth: 34,
  },
  topRank: {
    fontSize: 18,
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
});
