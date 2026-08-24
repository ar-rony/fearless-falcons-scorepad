import { StyleSheet, View } from 'react-native';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { economy, formatOvers } from '@/engine/scoring';

/** Current bowler figures + tap to change bowler mid-over (retire/injury). */
export function BowlerStrip({
  bowlerId,
  bowlerFigures,
  resolveName,
  awaitingBowler,
  onChange,
}: {
  bowlerId?: string;
  bowlerFigures?: { legalBalls: number; runsConceded: number; maidens: number; wickets: number };
  resolveName: (id: string) => string;
  awaitingBowler: boolean;
  onChange: () => void;
}) {
  const label = bowlerId
    ? `${formatOvers(bowlerFigures?.legalBalls ?? 0)} - ${bowlerFigures?.maidens ?? 0} - ${
        bowlerFigures?.runsConceded ?? 0
      } - ${bowlerFigures?.wickets ?? 0}`
    : '';
  const econ =
    bowlerFigures && bowlerFigures.legalBalls > 0
      ? economy(bowlerFigures.runsConceded, bowlerFigures.legalBalls).toFixed(2)
      : '—';

  return (
    <Pressable onPress={onChange}>
      <ThemedView type="backgroundSelected" style={styles.row}>
        <View style={styles.left}>
          {awaitingBowler ? (
            <ThemedText type="smallBold" themeColor="primary">
              Select next bowler…
            </ThemedText>
          ) : (
            <>
              <ThemedText type="smallBold">{resolveName(bowlerId ?? '')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {label} · Econ {econ}
              </ThemedText>
            </>
          )}
        </View>
        {!awaitingBowler ? (
          <View style={styles.changeChip}>
            <ThemedText type="smallBold" themeColor="primary">
              CHANGE
            </ThemedText>
          </View>
        ) : null}
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: Spacing.two,
    minHeight: 44,
  },
  left: {
    gap: 1,
  },
  changeChip: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
