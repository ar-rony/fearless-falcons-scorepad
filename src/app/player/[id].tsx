import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { MiniBars } from '@/components/mini-bars';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { economy, strikeRate } from '@/engine/scoring';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import {
    playerTrends,
    processWindow,
    type PlayerTrend,
} from '@/services/career';
import * as db from '@/services/database';
import { describeError } from '@/services/database';
import type { CareerStats } from '@/services/stats';
import type { PlayerRow } from '@/types/db';

interface ProfileData {
  player: PlayerRow;
  stats: CareerStats;
  trends: PlayerTrend[];
  badges: { id: string; name: string; description: string; category: string }[];
}

async function loadProfile(playerId: string): Promise<ProfileData> {
  const [players, window, playerBadges, badges] = await Promise.all([
    db.listPlayers(0, 500),
    db.loadCareerWindow(60),
    db.listPlayerBadges([playerId]),
    db.listBadges(),
  ]);
  const player = players.find((p) => p.id === playerId);
  if (!player) throw new Error('Player not found.');

  const { perMatch, careers } = processWindow(window);

  return {
    player,
    stats: careers.get(playerId) ?? emptyCareer(playerId),
    trends: playerTrends(perMatch, playerId),
    badges: playerBadges
      .map((pb) => badges.find((b) => b.id === pb.badge_id))
      .filter((b): b is NonNullable<typeof b> => !!b),
  };
}

function emptyCareer(playerId: string): CareerStats {
  return {
    playerId,
    matches: 0,
    innings: 0,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    highest: 0,
    fifties: 0,
    hundreds: 0,
    outs: 0,
    wickets: 0,
    ballsBowled: 0,
    runsConceded: 0,
    maidens: 0,
    bestWickets: 0,
    bestRunsForWickets: 0,
    catches: 0,
    runOuts: 0,
  };
}

export default function PlayerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const theme = useTheme();
  const { data, loading, error, refresh } = useAsyncData(() => loadProfile(id), [id]);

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
          title="Couldn't load profile"
          message={describeError(error)}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      </Screen>
    );
  }

  const { player, stats, trends, badges } = data;
  const battingAvg = stats.outs > 0 ? (stats.runs / stats.outs).toFixed(1) : stats.runs > 0 ? stats.runs.toFixed(0) : '—';

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Pressable onPress={goBack} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
      </View>

      {/* Identity */}
      <View style={styles.identityRow}>
        <ThemedView lightColor={theme.primarySoft} darkColor={theme.primarySoft} style={styles.avatarBig}>
          <ThemedText type="subtitle" themeColor="primary">
            {initials(player.name)}
          </ThemedText>
        </ThemedView>
        <View style={styles.identityInfo}>
          <ThemedText type="subtitle" style={styles.name}>
            {player.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {roleLabel(player.role)} · {player.batting_style === 'right' ? 'Right-hand bat' : 'Left-hand bat'}
            {player.bowling_style !== 'none'
              ? ` · ${player.bowling_style === 'pace' ? 'Pace' : 'Spin'} bowler`
              : ''}
          </ThemedText>
        </View>
      </View>

      {/* Career snapshot */}
      <SectionHeader title="Career" />
      <View style={styles.statGrid}>
        <Stat label="Matches" value={String(stats.matches)} />
        <Stat label="Runs" value={String(stats.runs)} />
        <Stat label="Average" value={battingAvg} />
        <Stat label="Strike rate" value={stats.balls ? strikeRate(stats.runs, stats.balls).toFixed(1) : '—'} />
        <Stat label="Highest" value={String(stats.highest)} />
        <Stat label="50s / 100s" value={`${stats.fifties} / ${stats.hundreds}`} />
        <Stat label="4s / 6s" value={`${stats.fours} / ${stats.sixes}`} />
        <Stat label="Wickets" value={String(stats.wickets)} />
        <Stat label="Economy" value={stats.ballsBowled ? economy(stats.runsConceded, stats.ballsBowled).toFixed(2) : '—'} />
        <Stat label="Best bowling" value={stats.wickets ? `${stats.bestWickets}/${stats.bestRunsForWickets}` : '—'} />
        <Stat label="Catches" value={String(stats.catches)} />
        <Stat label="Run-outs" value={String(stats.runOuts)} />
      </View>

      {/* Form trends */}
      {trends.length > 1 ? (
        <>
          <SectionHeader title="Recent form" />
          <ThemedView type="backgroundElement" style={styles.chartCard}>
            <ThemedText type="small" themeColor="textSecondary">
              Runs per match
            </ThemedText>
            <MiniBars values={trends.slice(-8).map((t) => t.runs)} labels={trends.slice(-8).map((t) => t.label)} />
            <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
              Wickets per match
            </ThemedText>
            <MiniBars values={trends.slice(-8).map((t) => t.wickets)} height={48} />
          </ThemedView>
        </>
      ) : null}

      {/* Badges */}
      <SectionHeader title={`Achievements (${badges.length})`} />
      {badges.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Play matches to earn the first badge.
        </ThemedText>
      ) : (
        <View style={styles.badgeGrid}>
          {badges.map((badge) => (
            <ThemedView key={badge.id} type="backgroundElement" style={styles.badgeCard}>
              <Ionicons
                name={
                  badge.category === 'bowling'
                    ? 'flame-outline'
                    : badge.category === 'fielding'
                      ? 'hand-left-outline'
                      : badge.category === 'special'
                        ? 'medal-outline'
                        : 'baseball-outline'
                }
                size={20}
                color={theme.accent}
              />
              <ThemedText type="smallBold">{badge.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {badge.description}
              </ThemedText>
            </ThemedView>
          ))}
        </View>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <ThemedView type="backgroundElement" style={styles.statBox}>
      <ThemedText type="default" style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </ThemedView>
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
    alignItems: 'flex-start',
  },
  identityRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'center',
  },
  avatarBig: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 24,
    lineHeight: 30,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  statBox: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.small,
    gap: 1,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statValue: {
    fontWeight: '700',
  },
  chartCard: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.one * 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  badgeCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
