import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { EXTRA_LABELS, type DeliveryRecord } from '@/types/cricket';

/** Recent deliveries strip: `1 4 0 WD 2 W 6` with undo affordance nearby. */
export function BallTimeline({ balls }: { balls: DeliveryRecord[] }) {
  const theme = useTheme();
  const recent = balls.slice(-9);

  return (
    <View style={styles.row}>
      {recent.map((ball) => {
        const isWicket = ball.wicket !== undefined && ball.wicket.type !== 'retired_hurt';
        const label = ballLabel(ball);
        return (
          <Animated.View key={ball.id} entering={FadeIn.duration(160)}>
            <ThemedView
              type="backgroundElement"
              style={[
                styles.ball,
                isWicket && { backgroundColor: theme.danger },
                ball.extraType === 'wide' && styles.illegal,
                ball.extraType === 'no_ball' && styles.illegal,
              ]}>
              <ThemedText
                type="smallBold"
                style={isWicket ? { color: theme.onPrimary } : undefined}>
                {label}
              </ThemedText>
            </ThemedView>
          </Animated.View>
        );
      })}
      {balls.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          First ball of the innings…
        </ThemedText>
      ) : null}
    </View>
  );
}

export function ballLabel(ball: DeliveryRecord): string {
  if (ball.wicket && ball.wicket.type !== 'retired_hurt') return 'W';
  const type = ball.extraType;
  if (!type) return String(ball.runsOffBat);
  const base = EXTRA_LABELS[type];
  // No-ball: show bat runs when the batter scored off it.
  if (type === 'no_ball' && ball.runsOffBat > 0) return `${base}${ball.runsOffBat}`;
  // Otherwise show the total when it exceeds the standard single.
  return ball.extraRuns > 1 ? `${base}${ball.extraRuns}` : base;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
    minHeight: 36,
    alignItems: 'center',
  },
  ball: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illegal: {
    borderRadius: Radius.small,
  },
});
