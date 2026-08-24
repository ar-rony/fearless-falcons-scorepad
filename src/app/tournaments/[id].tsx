import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MatchCard } from '@/components/match-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import * as db from '@/services/database';
import { describeError } from '@/services/database';
import type { TeamRow, TournamentRow } from '@/types/db';

interface TournamentDetailData {
  tournament: TournamentRow;
  teams: TeamRow[];
  matches: db.MatchSummary[];
  availableTeams: TeamRow[];
  table: {
    teamId: string;
    name: string;
    played: number;
    won: number;
    lost: number;
    tied: number;
    points: number;
    runsFor: number;
    ballsFor: number;
    runsAgainst: number;
    ballsAgainst: number;
    nrr: number;
  }[];
}

async function loadTournament(tournamentId: string): Promise<TournamentDetailData> {
  const [tournaments, allTeams, matches] = await Promise.all([
    db.listTournaments(),
    db.listTeams(),
    db.listMatches({ statuses: ['live', 'upcoming', 'completed'], limit: 200 }),
  ]);
  const tournament = tournaments.find((t) => t.id === tournamentId);
  if (!tournament) throw new Error('Tournament not found.');

  const tMatches = matches.filter((m) => m.tournament_id === tournamentId);
  const teamIds = new Set<string>();
  for (const m of tMatches) {
    teamIds.add(m.team_a_id);
    teamIds.add(m.team_b_id);
  }
  const teams = allTeams.filter((t) => teamIds.has(t.id));

  // Points table with NRR computed from completed match results.
  type Row = TournamentDetailData['table'][number];
  const rows = new Map<string, Row>();
  for (const team of teams) {
    rows.set(team.id, {
      teamId: team.id,
      name: team.name,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      points: 0,
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
      nrr: 0,
    });
  }
  for (const m of tMatches.filter((x) => x.status === 'completed')) {
    if (!rows.has(m.team_a_id) || !rows.has(m.team_b_id)) continue;
    const a = rows.get(m.team_a_id)!;
    const b = rows.get(m.team_b_id)!;
    a.played += 1;
    b.played += 1;
    if (m.result_type === 'tie') {
      a.tied += 1;
      b.tied += 1;
      a.points += tournament.points_tie;
      b.points += tournament.points_tie;
    } else if (m.winner_team_id === m.team_a_id) {
      a.won += 1;
      a.points += tournament.points_win;
      b.lost += 1;
      b.points += tournament.points_loss;
    } else if (m.winner_team_id === m.team_b_id) {
      b.won += 1;
      b.points += tournament.points_win;
      a.lost += 1;
      a.points += tournament.points_loss;
    }
  }
  for (const row of rows.values()) {
    const forRate = row.ballsFor > 0 ? (row.runsFor / row.ballsFor) * 6 : 0;
    const againstRate = row.ballsAgainst > 0 ? (row.runsAgainst / row.ballsAgainst) * 6 : 0;
    row.nrr = Math.round((forRate - againstRate) * 100) / 100;
  }

  return {
    tournament,
    teams,
    matches: tMatches,
    availableTeams: allTeams.filter((t) => !teamIds.has(t.id)),
    table: [...rows.values()].sort(
      (a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won,
    ),
  };
}

export default function TournamentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const theme = useTheme();
  const [addVisible, setAddVisible] = useState(false);
  const { data, loading, error, refresh } = useAsyncData(() => loadTournament(id), [id]);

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
        <EmptyState icon="⚠️" title="Couldn't load tournament" message={describeError(error)} actionLabel="Retry" onAction={() => void refresh()} />
      </Screen>
    );
  }

  const { tournament, teams, matches, table, availableTeams } = data;

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Pressable onPress={goBack} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
        <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
          {tournament.name}
        </ThemedText>
      </View>

      {/* Points table */}
      <ThemedText type="smallBold" themeColor="textSecondary">
        POINTS TABLE
      </ThemedText>
      {teams.length === 0 ? (
        <EmptyState icon="🛡️" title="No teams yet" message="Add teams to this tournament below." actionLabel="Add teams" onAction={() => setAddVisible(true)} />
      ) : (
        <>
          <View style={[styles.tableRow, styles.tableHead]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.tableName}>TEAM</ThemedText>
            <HeadCell text="P" /><HeadCell text="W" /><HeadCell text="L" /><HeadCell text="Pts" /><HeadCell text="NRR" />
          </View>
          {table.map((row, i) => (
            <View key={row.teamId} style={styles.tableRow}>
              <ThemedText style={styles.tableName} numberOfLines={1}>
                {i + 1}. {row.name}
              </ThemedText>
              <Cell text={String(row.played)} />
              <Cell text={String(row.won)} />
              <Cell text={String(row.lost)} />
              <Cell text={String(row.points)} bold />
              <Cell text={row.nrr > 0 ? `+${row.nrr}` : String(row.nrr)} />
            </View>
          ))}
          {availableTeams.length > 0 ? (
            <Pressable onPress={() => setAddVisible(true)}>
              <ThemedText type="smallBold" themeColor="primary">
                + Add team to tournament
              </ThemedText>
            </Pressable>
          ) : null}
        </>
      )}

      {/* Fixtures & results */}
      <ThemedText type="smallBold" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
        FIXTURES & RESULTS
      </ThemedText>
      {matches.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Start a match with this tournament selected to see fixtures here.
        </ThemedText>
      ) : (
        matches.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
      )}

      <BottomSheet visible={addVisible} onClose={() => setAddVisible(false)} title="Add teams">
        {availableTeams.map((team) => (
          <Pressable
            key={team.id}
            onPress={async () => {
              try {
                await db.addTeamToTournament(id, team.id);
                await refresh();
              } catch {
                // ignore; refresh shows state
              }
            }}>
            <ThemedView type="backgroundSelected" style={styles.sheetRow}>
              <ThemedText>{team.name}</ThemedText>
              <Ionicons name="add" size={16} color={theme.primary} />
            </ThemedView>
          </Pressable>
        ))}
        {availableTeams.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            All teams are already in this tournament.
          </ThemedText>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

function HeadCell({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.tableCol}>
      {text}
    </ThemedText>
  );
}

function Cell({ text, bold }: { text: string; bold?: boolean }) {
  return (
    <ThemedText
      type="small"
      style={[styles.tableCol, bold && styles.bold]}>
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  title: {
    flex: 1,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two + 1,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.one * 2,
  },
  tableHead: {
    opacity: 0.8,
  },
  tableName: {
    flex: 1,
    fontWeight: '600',
  },
  tableCol: {
    width: 38,
    textAlign: 'right',
  },
  bold: {
    fontWeight: '800',
  },
  sheetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.two + 6,
    borderRadius: Radius.small,
    marginBottom: Spacing.two,
  },
});
