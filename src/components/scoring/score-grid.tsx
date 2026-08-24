import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type RunValue = 0 | 1 | 2 | 3 | 4 | 6;
export type ExtraAction = 'wide' | 'no_ball' | 'bye' | 'leg_bye';

const PRIMARY_RUNS: RunValue[] = [0, 1, 2, 3, 4, 6];
const EXTRAS: { action: ExtraAction; label: string }[] = [
  { action: 'wide', label: 'WD' },
  { action: 'no_ball', label: 'NB' },
  { action: 'bye', label: 'BYE' },
  { action: 'leg_bye', label: 'LB' },
];

type Props = {
  enabled: boolean;
  onRun: (runs: RunValue) => void;
  /** Quick tap: standard single-run extra. */
  onExtra: (action: ExtraAction) => void;
  /** Long-press: open the custom extras sheet. */
  onExtraLong?: (action: ExtraAction) => void;
  onWicket: () => void;
};

/**
 * One-tap scoring grid. Large touch targets (≥56px), minimal chrome.
 * Tap = standard value; long-press an extras button for custom amounts.
 */
export function ScoreGrid({ enabled, onRun, onExtra, onExtraLong, onWicket }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <View style={styles.runGrid}>
        {PRIMARY_RUNS.map((runs) => (
          <Pressable key={runs} disabled={!enabled} onPress={() => onRun(runs)}>
            <ThemedView
              type="backgroundElement"
              style={[
                styles.runButton,
                !enabled && styles.disabled,
                (runs === 4 || runs === 6) && { backgroundColor: theme.primarySoft },
              ]}>
              <ThemedText style={[styles.runText, (runs === 4 || runs === 6) && { color: theme.primary }]}>
                {runs}
              </ThemedText>
            </ThemedView>
          </Pressable>
        ))}
      </View>

      <View style={styles.extraRow}>
        {EXTRAS.map((extra) => (
          <Pressable
            key={extra.action}
            disabled={!enabled}
            onPress={() => onExtra(extra.action)}
            onLongPress={onExtraLong ? () => onExtraLong(extra.action) : undefined}>
            <ThemedView type="backgroundSelected" style={[styles.extraButton, !enabled && styles.disabled]}>
              <ThemedText type="smallBold">{extra.label}</ThemedText>
            </ThemedView>
          </Pressable>
        ))}
        <Pressable disabled={!enabled} onPress={onWicket} onLongPress={onWicket}>
          <Animated.View entering={FadeInDown.duration(180)}>
            <ThemedView lightColor={theme.danger} darkColor={theme.danger} style={[styles.wicketButton, !enabled && styles.disabled]}>
              <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                WICKET
              </ThemedText>
            </ThemedView>
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  runGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  runButton: {
    width: '31%',
    minWidth: 96,
    flexGrow: 1,
    height: 62,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runText: {
    fontSize: 26,
    fontWeight: '800',
  },
  extraRow: {
    flexDirection: 'row',
    gap: 8,
  },
  extraButton: {
    flexGrow: 1,
    height: 48,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  wicketButton: {
    flexGrow: 1.2,
    height: 48,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  disabled: {
    opacity: 0.4,
  },
});
