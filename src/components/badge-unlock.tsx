import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Short premium unlock animation for a newly earned badge.
 * Auto-dismisses after ~2.2s so live scoring is never blocked long.
 */
export function BadgeUnlock({
  award,
  onDone,
}: {
  award: { playerName: string; badgeName: string } | null;
  onDone: () => void;
}) {
  const theme = useTheme();

  useEffect(() => {
    if (!award) return;
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, [award, onDone]);

  if (!award) return null;

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View entering={FadeInDown.springify().damping(14)} exiting={FadeOutDown.duration(250)}>
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.accent }]}>
          <ThemedText style={styles.medal}>🏅</ThemedText>
          <View>
            <ThemedText type="small" themeColor="textSecondary">
              Badge unlocked
            </ThemedText>
            <ThemedText type="smallBold">{award.badgeName}</ThemedText>
            <ThemedText type="small" themeColor="primary">
              {award.playerName}
            </ThemedText>
          </View>
        </ThemedView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 120,
    alignItems: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  medal: {
    fontSize: 26,
  },
});
