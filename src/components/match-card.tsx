import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { MatchSummary } from '@/services/database';

type MatchCardProps = {
  match: MatchSummary;
  index?: number;
};

/** Compact match card used on Home and in the Matches history. */
export function MatchCard({ match, index = 0 }: MatchCardProps) {
  const router = useRouter();
  const theme = useTheme();

  const statusColor =
    match.status === 'live'
      ? theme.success
      : match.status === 'completed'
        ? theme.textSecondary
        : theme.warning;

  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 40).duration(220)}>
      <Pressable onPress={() => router.push(`/match/${match.id}`)}>
        <ThemedView
          type="backgroundElement"
          style={[styles.card, { borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {match.overs_limit} overs{match.venue ? ` · ${match.venue}` : ''}
            </ThemedText>
            <View style={[styles.badge, { backgroundColor: statusColor }]}>
              <ThemedText style={[styles.badgeText, { color: theme.onPrimary }]}>
                {match.status === 'live'
                  ? 'LIVE'
                  : match.status === 'completed'
                    ? 'RESULT'
                    : match.status.toUpperCase()}
              </ThemedText>
            </View>
          </View>

          <View style={styles.teamsRow}>
            <ThemedText type="default" style={styles.teamName} numberOfLines={1}>
              {match.team_a.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              vs
            </ThemedText>
            <ThemedText type="default" style={[styles.teamName, styles.alignRight]} numberOfLines={1}>
              {match.team_b.name}
            </ThemedText>
          </View>

          {match.result_text ? (
            <ThemedText type="smallBold" themeColor="primary">
              {match.result_text}
            </ThemedText>
          ) : null}
        </ThemedView>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  teamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  teamName: {
    fontWeight: '600',
    flexShrink: 1,
  },
  alignRight: {
    textAlign: 'right',
  },
  badge: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
