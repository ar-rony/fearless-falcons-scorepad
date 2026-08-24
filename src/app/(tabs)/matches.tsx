import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { MatchCard } from '@/components/match-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAsyncData } from '@/hooks/use-async-data';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

const FILTERS = ['live', 'upcoming', 'completed'] as const;
type Filter = (typeof FILTERS)[number];

export default function MatchesScreen() {
  const [filter, setFilter] = useState<Filter>('live');
  const theme = useTheme();
  const { data, loading, error, refresh } = useAsyncData(
    () => db.listMatches({ statuses: [...FILTERS], limit: 100 }),
    [],
  );

  const matches = useMemo(
    () => {
      const ordered = [...(data ?? [])].sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        return 0;
      });
      return filter === 'completed' || filter === 'live'
        ? ordered.filter((m) => m.status === filter)
        : ordered.filter((m) => m.status === 'upcoming');
    },
    [data, filter],
  );

  return (
    <Screen>
      <ThemedText type="subtitle">Matches</ThemedText>

      <View style={styles.filters}>
        {FILTERS.map((f) => {
          const active = f === filter;
          return (
            <Pressable key={f} onPress={() => setFilter(f)}>
              <ThemedView
                type="backgroundElement"
                style={[
                  styles.filterChip,
                  active && { backgroundColor: theme.primary },
                ]}>
                <ThemedText
                  type="smallBold"
                  style={{ color: active ? '#FFFFFF' : theme.textSecondary }}>
                  {f.toUpperCase()}
                </ThemedText>
              </ThemedView>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <EmptyState
          icon="📡"
          title="Couldn't load matches"
          message={describeError(error)}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          icon="🏏"
          title={`No ${filter} matches`}
          message={
            filter === 'upcoming'
              ? 'Create a new match from the Home screen.'
              : `${filter.charAt(0).toUpperCase() + filter.slice(1)} matches will appear here.`
          }
        />
      ) : (
        matches.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
