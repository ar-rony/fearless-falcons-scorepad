import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  formatOvers,
  requiredRunRate,
  runRate,
} from '@/engine/scoring';
import type { InningsState } from '@/types/cricket';

/** Big score header with chase information for the second innings. */
export function ScoreHero({ innings, oversLimit }: { innings: InningsState; oversLimit: number }) {
  const theme = useTheme();
  const chasing = innings.target !== undefined;

  return (
    <Animated.View entering={FadeInDown.duration(200)} style={styles.wrap}>
      <View style={styles.scoreRow}>
        <Animated.Text key={innings.runs} style={[styles.score, { color: theme.text }]}>
          {innings.runs}
          <Text style={[styles.wickets, { color: theme.textSecondary }]}>
            /{Math.min(innings.wickets, 10)}
          </Text>
        </Animated.Text>
      </View>
      <ThemedText themeColor="textSecondary" style={styles.overs}>
        {formatOvers(innings.legalBalls)} OVERS{chasing ? '' : ` · RR ${runRate(innings.runs, innings.legalBalls).toFixed(2)}`}
      </ThemedText>

      {chasing && innings.target !== undefined ? (
        <View style={[styles.chaseBox, { backgroundColor: theme.primarySoft }]}>
          <ThemedText type="smallBold" themeColor="primary">
            {needText(innings, oversLimit)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            REQ {requiredRunRate(innings.target, innings.runs, innings.legalBalls, oversLimit).toFixed(2)}
          </ThemedText>
        </View>
      ) : null}
    </Animated.View>
  );
}

function needText(innings: InningsState, oversLimit: number): string {
  const target = innings.target ?? 0;
  const need = Math.max(0, target - innings.runs);
  const ballsLeft = Math.max(0, oversLimit * 6 - innings.legalBalls);
  return `NEED ${need} FROM ${ballsLeft} BALLS`;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.two,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  score: {
    fontSize: 64,
    fontWeight: '800',
    lineHeight: 72,
    fontVariant: ['tabular-nums'],
  },
  wickets: {
    fontSize: 28,
    fontWeight: '700',
  },
  overs: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  chaseBox: {
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
    alignItems: 'center',
    gap: 1,
  },
});
