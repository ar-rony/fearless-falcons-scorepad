import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MatchCard } from '@/components/match-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { processWindow, topBy } from '@/services/career';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

interface HomeData {
  liveMatches: db.MatchSummary[];
  recentMatches: db.MatchSummary[];
  topScorerId: string;
  topScorerName: string;
  topScorerRuns: number;
  topBowlerId: string;
  topBowlerName: string;
  topBowlerWickets: number;
  recentBadges: Awaited<ReturnType<typeof db.listRecentBadges>>;
}

async function loadHome(): Promise<HomeData> {
  const [liveMatches, recentMatches, window] = await Promise.all([
    db.listMatches({ statuses: ['live'], limit: 5 }),
    db.listMatches({ statuses: ['completed'], limit: 3 }),
    db.loadCareerWindow(30).catch(() => []),
  ]);
  const { careers } = processWindow(window);
  const scorers = topBy(careers, 'runs', 1);
  const bowlers = topBy(careers, 'wickets', 1);
  const leaderIds = [scorers[0]?.playerId, bowlers[0]?.playerId].filter(
    (id): id is string => Boolean(id),
  );
  const playerNames = await db.listPlayerNames(leaderIds).catch(() => ({}));
  let badges: Awaited<ReturnType<typeof db.listRecentBadges>> = [];
  try {
    badges = await db.listRecentBadges(3);
  } catch {
    // Badges are decorative here; ignore failures.
  }
  return {
    liveMatches,
    recentMatches,
    topScorerId: scorers[0]?.playerId ?? '',
    topScorerName: playerNames[scorers[0]?.playerId ?? ''] ?? '',
    topScorerRuns: scorers[0]?.value ?? 0,
    topBowlerId: bowlers[0]?.playerId ?? '',
    topBowlerName: playerNames[bowlers[0]?.playerId ?? ''] ?? '',
    topBowlerWickets: bowlers[0]?.value ?? 0,
    recentBadges: badges,
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { data, loading, error } = useAsyncData(loadHome, []);

  const playerName = (id: string) => {
    for (const badge of data?.recentBadges ?? []) {
      if (badge.player_id === id && badge.player_name) return badge.player_name;
    }
    return id ? `Player ${id.slice(0, 6)}` : '';
  };

  return (
    <Screen>
      <SafeAreaView edges={['top']} style={styles.safe}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.kicker}>
          START FAST · SCORE FAST · SYNC LIVE
        </ThemedText>
        <View style={styles.titleRow}>
          <View style={styles.brandBlock}>
            <ThemedText type="title" style={styles.title}>
              Fearless Falcons
            </ThemedText>
            <ThemedText type="subtitle" themeColor="primary">
              ScorePad
            </ThemedText>
          </View>
          <Ionicons name="flash-outline" size={40} color={theme.accent} />
        </View>

        <Pressable onPress={() => router.push('/match/new')}>
          <ThemedView
            type="backgroundElement"
            lightColor={theme.primary}
            darkColor={theme.primary}
            style={[styles.startButton]}>
            <Ionicons name="add-circle-outline" size={26} color={theme.onPrimary} />
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 16 }}>
              Start New Match
            </ThemedText>
          </ThemedView>
        </Pressable>
      </SafeAreaView>

      <SectionHeader title="Quick links" />
      <View style={styles.linksRow}>
        <LinkChip icon="stats-chart-outline" label="Rankings" href="/rankings" />
        <LinkChip icon="trending-up-outline" label="Statistics" href="/statistics" />
        <LinkChip icon="trophy-outline" label="Tournaments" href="/tournaments" />
      </View>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <EmptyState icon="⚠️" title="Couldn't load your dashboard" message={describeError(error)} />
      ) : (
        <>
          <SectionHeader title="Live matches" actionLabel="All" onAction={() => router.push('/matches')} />
          {data?.liveMatches.length ? (
            data.liveMatches.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              No live matches right now.
            </ThemedText>
          )}

          <SectionHeader title="Top performers" actionLabel="More" onAction={() => router.push('/rankings')} />
          <View style={styles.perfRow}>
            <PerfCard
              icon="baseball-outline"
              title="Top run scorer"
              value={data?.topScorerName || (data?.topScorerId ? playerName(data.topScorerId) : '—')}
              detail={`${data?.topScorerRuns ?? 0} runs`}
              onPress={() => data?.topScorerId && router.push(`/player/${data.topScorerId}`)}
            />
            <PerfCard
              icon="flame-outline"
              title="Top wicket taker"
              value={data?.topBowlerName || (data?.topBowlerId ? playerName(data.topBowlerId) : '—')}
              detail={`${data?.topBowlerWickets ?? 0} wickets`}
              onPress={() => data?.topBowlerId && router.push(`/player/${data.topBowlerId}`)}
            />
          </View>

          <SectionHeader title="Recent achievements" />
          {data?.recentBadges.length ? (
            <View style={styles.badgeList}>
              {data.recentBadges.map((b) => (
                <Pressable key={`${b.player_id}:${b.badge_id}`} onPress={() => router.push(`/player/${b.player_id}`)}>
                  <ThemedView type="backgroundElement" style={styles.badgeRow}>
                    <Ionicons name="medal-outline" size={18} color={theme.accent} />
                    <ThemedText type="smallBold">{b.badge.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.badgePlayer}>
                      {b.player_name}
                    </ThemedText>
                  </ThemedView>
                </Pressable>
              ))}
            </View>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Score a match to unlock the first badges.
            </ThemedText>
          )}

          <SectionHeader title="Recent matches" actionLabel="History" onAction={() => router.push('/matches')} />
          {data?.recentMatches.length ? (
            data.recentMatches.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Completed matches will appear here.
            </ThemedText>
          )}
        </>
      )}
    </Screen>
  );
}

function LinkChip({ icon, label, href }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; href: string }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Pressable style={styles.linkFlex} onPress={() => router.push(href as Href)}>
      <ThemedView type="backgroundElement" style={styles.linkChip}>
        <Ionicons name={icon} size={18} color={theme.primary} />
        <ThemedText type="smallBold">{label}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

function PerfCard({
  icon,
  title,
  value,
  detail,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  value: string;
  detail: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable style={styles.linkFlex} onPress={onPress}>
      <ThemedView type="backgroundElement" style={styles.perfCard}>
        <Ionicons name={icon} size={20} color={theme.accent} />
        <ThemedText type="small" themeColor="textSecondary">
          {title}
        </ThemedText>
        <ThemedText type="smallBold" numberOfLines={1}>
          {value}
        </ThemedText>
        <ThemedText type="small" themeColor="primary">
          {detail}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    gap: Spacing.two,
  },
  kicker: {
    letterSpacing: 1.2,
    fontSize: 11,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  title: {
    fontSize: 34,
    lineHeight: 40,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Radius.medium,
    marginTop: Spacing.two,
  },
  linksRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  linkFlex: {
    flex: 1,
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one * 2,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  perfRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  perfCard: {
    gap: 2,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeList: {
    gap: Spacing.two,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.small,
  },
  badgePlayer: {
    marginLeft: 'auto',
  },
});
