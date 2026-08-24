import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { TeamFormSheet } from '@/components/forms/team-form-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { processWindow } from '@/services/career';
import * as db from '@/services/database';
import { describeError } from '@/services/database';
import type { PlayerRow, TeamRow } from '@/types/db';

interface TeamDetailData {
  team: TeamRow;
  roster: PlayerRow[];
  allPlayers: PlayerRow[];
  stats: {
    played: number;
    wins: number;
    losses: number;
    ties: number;
    runsScored: number;
    runsConceded: number;
    winPercent: number;
  };
}

async function loadTeam(teamId: string): Promise<TeamDetailData> {
  const [teams, roster, allPlayers, window] = await Promise.all([
    db.listTeams(),
    db.listTeamPlayers(teamId),
    db.listPlayers(0, 300).catch(() => []),
    db.loadCareerWindow(60).catch(() => []),
  ]);
  const team = teams.find((t) => t.id === teamId);
  if (!team) throw new Error('Team not found.');

  const { perMatch } = processWindow(window);
  const stats = { played: 0, wins: 0, losses: 0, ties: 0, runsScored: 0, runsConceded: 0 };
  for (const { match, states } of perMatch) {
    const involved =
      match.team_a_id === teamId ||
      match.team_b_id === teamId ||
      states.some((s) => s.battingTeamId === teamId);
    if (!involved) continue;
    stats.played += 1;
    const forInnings = states.filter((s) => s.battingTeamId === teamId);
    const against = states.filter((s) => s.bowlingTeamId === teamId);
    stats.runsScored += forInnings.reduce((sum, s) => sum + s.runs, 0);
    stats.runsConceded += against.reduce((sum, s) => sum + s.runs, 0);
    if (match.result_type === 'tie') stats.ties += 1;
    else if (match.winner_team_id === teamId) stats.wins += 1;
    else if (match.winner_team_id) stats.losses += 1;
  }

  return {
    team,
    roster,
    allPlayers,
    stats: {
      ...stats,
      winPercent:
        stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0,
    },
  };
}

export default function TeamDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const [addVisible, setAddVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const { data, loading, error, refresh } = useAsyncData(() => loadTeam(id), [id]);

  const addPlayer = async (playerId: string) => {
    try {
      await db.addPlayerToTeam(id, playerId);
      setAddVisible(false);
      await refresh();
    } catch {
      // surfaced via refresh error state
    }
  };

  const removePlayer = async (playerId: string) => {
    try {
      await db.removePlayerFromTeam(id, playerId);
      await refresh();
    } catch {
      // ignore
    }
  };

  const updateTeam = async (draft: { name: string; short_name: string }) => {
    try {
      const updated = await db.updateTeam(id, draft);
      await refresh();
      return updated;
    } catch {
      return null;
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete team?',
      'This deletes the team, squad membership, tournaments links, and its matches. Players will not be deleted.',
      [
        { text: 'Keep team', style: 'cancel' },
        {
          text: 'Delete team',
          style: 'destructive',
          onPress: () => {
            void db.deleteTeam(id).then(() => router.replace('/teams')).catch(() => {
              Alert.alert('Delete failed', 'Could not delete this team. Please try again.');
            });
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <Screen>
        <ListSkeleton rows={5} />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen>
        <EmptyState
          icon="⚠️"
          title="Couldn't load team"
          message={describeError(error)}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      </Screen>
    );
  }

  const { team, roster, allPlayers, stats } = data;
  const available = allPlayers.filter((p) => !roster.some((r) => r.id === p.id));

  return (
    <Screen>
      <BackButton />

      <View style={styles.header}>
        <ThemedView lightColor={theme.primarySoft} darkColor={theme.primarySoft} style={styles.logo}>
          <ThemedText type="subtitle" themeColor="primary">
            {(team.short_name || team.name.slice(0, 3)).toUpperCase()}
          </ThemedText>
        </ThemedView>
        <View style={styles.headerInfo}>
          <ThemedText type="subtitle" style={styles.teamName}>
            {team.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {stats.played} matches · {stats.winPercent}% win rate
          </ThemedText>
        </View>
        <View style={styles.teamActions}>
          <Pressable onPress={() => setEditVisible(true)} hitSlop={8} accessibilityLabel="Edit team">
            <Ionicons name="create-outline" size={21} color={theme.primary} />
          </Pressable>
          <Pressable onPress={confirmDelete} hitSlop={8} accessibilityLabel="Delete team">
            <Ionicons name="trash-outline" size={21} color={theme.danger} />
          </Pressable>
        </View>
      </View>

      <View style={styles.statsRow}>
        <StatBox label="W" value={stats.wins} />
        <StatBox label="L" value={stats.losses} />
        <StatBox label="T" value={stats.ties} />
        <StatBox label="For" value={stats.runsScored} />
        <StatBox label="Against" value={stats.runsConceded} />
      </View>

      <View style={styles.rosterHeader}>
        <ThemedText type="smallBold">SQUAD ({roster.length})</ThemedText>
        <Pressable onPress={() => setAddVisible(true)}>
          <ThemedText type="smallBold" themeColor="primary">
            + Add player
          </ThemedText>
        </Pressable>
      </View>

      {roster.length === 0 ? (
        <EmptyState
          icon="🧢"
          title="Empty squad"
          message="Add players to this team so they can be picked in matches."
          actionLabel="Add players"
          onAction={() => setAddVisible(true)}
        />
      ) : (
        roster.map((player) => (
          <Pressable key={player.id} onPress={() => router.push(`/player/${player.id}`)}>
            <ThemedView type="backgroundElement" style={styles.playerRow}>
              <ThemedText style={styles.playerName}>{player.name}</ThemedText>
              <Pressable hitSlop={10} onPress={() => void removePlayer(player.id)}>
                <Ionicons name="remove-circle-outline" size={20} color={theme.danger} />
              </Pressable>
            </ThemedView>
          </Pressable>
        ))
      )}

      <BottomSheet visible={addVisible} onClose={() => setAddVisible(false)} title="Add to squad">
        <FlatList
          data={available}
          keyExtractor={(p) => p.id}
          style={styles.sheetList}
          renderItem={({ item }) => (
            <Pressable onPress={() => void addPlayer(item.id)}>
              <ThemedView type="backgroundSelected" style={styles.sheetRow}>
                <ThemedText>{item.name}</ThemedText>
                <Ionicons name="add" size={16} color={theme.primary} />
              </ThemedView>
            </Pressable>
          )}
          ListEmptyComponent={
            <ThemedText type="small" themeColor="textSecondary" style={styles.sheetEmpty}>
              All known players are already in this squad.
            </ThemedText>
          }
        />
      </BottomSheet>

      <TeamFormSheet
        visible={editVisible}
        onClose={() => setEditVisible(false)}
        onSubmit={updateTeam}
        initialTeam={team}
        title="Edit team"
      />
    </Screen>
  );
}

function BackButton() {
  const router = useRouter();
  const theme = useTheme();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <Pressable onPress={goBack} style={styles.back} hitSlop={8}>
      <Ionicons name="arrow-back" size={22} color={theme.text} />
    </Pressable>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  return (
    <ThemedView type="backgroundElement" style={styles.statBox}>
      <ThemedText type="default">{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'flex-start',
    padding: Spacing.one,
  },
  header: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  teamActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  teamName: {
    fontSize: 24,
    lineHeight: 30,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.small,
    gap: 1,
  },
  rosterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    borderRadius: Radius.small,
  },
  playerName: {
    fontWeight: '500',
  },
  sheetList: {
    maxHeight: 380,
  },
  sheetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.two + 6,
    borderRadius: Radius.small,
    marginBottom: Spacing.two,
  },
  sheetEmpty: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
});
