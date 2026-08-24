import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { strikeRate } from '@/engine/scoring';
import { useTheme } from '@/hooks/use-theme';
import type { InningsState } from '@/types/cricket';

/** Striker + non-striker rows with live figures. */
export function BattersStrip({
  innings,
  resolveName,
  onSwapStrike,
  onAddBatter,
}: {
  innings: InningsState;
  resolveName: (id: string) => string;
  onSwapStrike?: () => void;
  onAddBatter?: () => void;
}) {
  const striker = innings.strikerId ? innings.batters[innings.strikerId] : undefined;
  const nonStriker = innings.nonStrikerId ? innings.batters[innings.nonStrikerId] : undefined;

  return (
    <View style={styles.gap}>
      <BatterRow
        batter={striker}
        onStrike
        resolveName={resolveName}
        placeholder={innings.awaitingNewBatter ? 'Select new batter…' : '—'}
        onSwapStrike={onSwapStrike}
        onAddBatter={onAddBatter}
      />
      <BatterRow batter={nonStriker} resolveName={resolveName} />
    </View>
  );
}

function BatterRow({
  batter,
  onStrike = false,
  resolveName,
  placeholder,
  onSwapStrike,
  onAddBatter,
}: {
  batter?: InningsState['batters'][string];
  onStrike?: boolean;
  resolveName: (id: string) => string;
  placeholder?: string;
  onSwapStrike?: () => void;
  onAddBatter?: () => void;
}) {
  const theme = useTheme();
  if (!batter) {
    return (
      <ThemedView type="backgroundSelected" style={[styles.row, styles.placeholder]}>
        <ThemedText type="small" themeColor="textSecondary">
          {placeholder ?? '—'}
        </ThemedText>
      </ThemedView>
    );
  }
  return (
    <ThemedView type="backgroundElement" style={[styles.row, onStrike && { borderColor: theme.primary }]}>
      <View style={styles.nameCol}>
        <View style={styles.nameWrap}>
          {onStrike ? <View style={[styles.strikeDot, { backgroundColor: theme.success }]} /> : null}
          <ThemedText numberOfLines={1} style={onStrike ? styles.bold : undefined}>
            {resolveName(batter.id)}
          </ThemedText>
        </View>
        {onStrike ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.detail}>
            4s {batter.fours} · 6s {batter.sixes} · SR {strikeRate(batter.runs, batter.balls).toFixed(1)}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText type="default" style={styles.figures}>
        {batter.runs}
        <ThemedText themeColor="textSecondary"> ({batter.balls})</ThemedText>
      </ThemedText>
      {onAddBatter ? (
        <Pressable onPress={onAddBatter} hitSlop={8} accessibilityLabel="Add batter">
          <Ionicons name="person-add-outline" size={18} color={theme.primary} />
        </Pressable>
      ) : null}
      {onSwapStrike ? (
        <Pressable onPress={onSwapStrike} hitSlop={8} accessibilityLabel="Swap strike">
          <Ionicons name="swap-horizontal-outline" size={18} color={theme.accent} />
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  gap: {
    gap: Spacing.one * 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.small,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two + 4,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
  },
  nameCol: {
    flex: 1,
    gap: 0,
  },
  nameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  strikeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bold: {
    fontWeight: '700',
  },
  detail: {
    fontSize: 11,
    marginLeft: 12,
  },
  figures: {
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  placeholder: {
    opacity: 0.6,
  },
});
