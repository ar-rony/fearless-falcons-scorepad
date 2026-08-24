import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { MatchCard } from '@/components/match-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

const FILTERS = ['live', 'upcoming', 'completed', 'archive'] as const;
type Filter = (typeof FILTERS)[number];

export default function MatchesScreen() {
  const [filter, setFilter] = useState<Filter>('live');
  const theme = useTheme();
  const { data, loading, error, refresh } = useAsyncData(
    () => db.listMatches({ statuses: ['live', 'upcoming', 'completed', 'no_result'], limit: 100 }),
    [],
  );

  const matches = useMemo(
    () => {
      const ordered = [...(data ?? [])].sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        return 0;
      });
      if (filter === 'archive') return ordered.filter((m) => m.status === 'no_result');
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
                  style={{ color: active ? theme.onPrimary : theme.textSecondary }}>
                  {f === 'archive' ? 'ARCHIVE' : f.toUpperCase()}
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
        matches.map((m, i) => (
          <View key={m.id}>
            <MatchCard match={m} index={i} />
            {filter === 'archive' ? (
              <Pressable
                onPress={() => {
                  Alert.alert('Delete archived match?', 'This permanently deletes the match and its scorecard.', [
                    { text: 'Keep match', style: 'cancel' },
                    {
                      text: 'Delete permanently',
                      style: 'destructive',
                      onPress: () => {
                        void db.deleteMatch(m.id).then(refresh).catch(() => {
                          Alert.alert('Delete failed', 'Could not delete this match. Please try again.');
                        });
                      },
                    },
                  ]);
                }}
                style={styles.deleteButton}>
                <ThemedText type="smallBold" themeColor="danger">Delete permanently</ThemedText>
              </Pressable>
            ) : null}
          </View>
        ))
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
  deleteButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
});
