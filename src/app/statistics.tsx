import { View, StyleSheet } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { SectionHeader } from '@/components/ui/section-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import * as db from '@/services/database';
import { describeError } from '@/services/database';
import { processWindow, topBy } from '@/services/career';

interface StatisticsData {
  matches: number;
  deliveries: number;
  totalRuns: number;
  totalWickets: number;
  topScorers: { playerId: string; value: number }[];
  topBowlers: { playerId: string; value: number }[];
  names: Record<string, string>;
}

async function loadStatistics(): Promise<StatisticsData> {
  const window = await db.loadCareerWindow(60);
  const { careers } = processWindow(window);
  let deliveries = 0;
  for (const entry of window) deliveries += entry.deliveries.length;

  const scorers = topBy(careers, 'runs', 5);
  const bowlers = topBy(careers, 'wickets', 5);
  const ids = [...new Set([...scorers, ...bowlers].map((r) => r.playerId))];
  const names = await db.listPlayerNames(ids).catch(() => ({}));

  return {
    matches: window.length,
    deliveries,
    totalRuns: [...careers.values()].reduce((sum, s) => sum + s.runs, 0),
    totalWickets: [...careers.values()].reduce((sum, s) => sum + s.wickets, 0),
    topScorers: scorers,
    topBowlers: bowlers,
    names,
  };
}

export default function StatisticsScreen() {
  const { data, loading, error, refresh } = useAsyncData(loadStatistics, []);

  return (
    <Screen>
      <ThemedText type="subtitle">Statistics</ThemedText>

      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <EmptyState icon="📡" title="Couldn't load statistics" message={describeError(error)} actionLabel="Retry" onAction={() => void refresh()} />
      ) : !data || data.matches === 0 ? (
        <EmptyState icon="📊" title="No data yet" message="Score your first match to see statistics here." />
      ) : (
        <>
          <SectionHeader title="All-time (last 60 matches)" />
          <View style={styles.heroRow}>
            <Hero label="Matches" value={data.matches} />
            <Hero label="Deliveries" value={data.deliveries} />
            <Hero label="Runs" value={data.totalRuns} />
            <Hero label="Wickets" value={data.totalWickets} />
          </View>

          <SectionHeader title="Most runs" />
          {data.topScorers.map((row, i) => (
            <StatRow key={row.playerId} rank={i + 1} name={data.names[row.playerId] ?? 'Unknown'} value={`${row.value} runs`} />
          ))}

          <SectionHeader title="Most wickets" />
          {data.topBowlers.map((row, i) => (
            <StatRow key={row.playerId} rank={i + 1} name={data.names[row.playerId] ?? 'Unknown'} value={`${row.value} wkts`} />
          ))}
        </>
      )}
    </Screen>
  );
}

function Hero({ label, value }: { label: string; value: number }) {
  return (
    <ThemedView type="backgroundElement" style={styles.hero}>
      <ThemedText type="subtitle" style={styles.heroValue}>
        {value.toLocaleString()}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </ThemedView>
  );
}

function StatRow({ rank, name, value }: { rank: number; name: string; value: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.row}>
      <ThemedText style={styles.rank}>{rank}</ThemedText>
      <ThemedText numberOfLines={1} style={styles.name}>
        {name}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  heroRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroValue: {
    fontSize: 22,
    lineHeight: 28,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rank: {
    fontWeight: '800',
    width: 18,
    textAlign: 'center',
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
});
