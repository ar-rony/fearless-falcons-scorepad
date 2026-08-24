import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ExtraType } from '@/types/cricket';

/** Custom extra amounts (long-press WD/NB/BYE/LB) incl. penalty runs. */
export function ExtrasSheet({
  visible,
  kind,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  kind: ExtraType;
  onClose: () => void;
  onConfirm: (kind: ExtraType, amount: number, runsOffBat?: number) => void;
}) {
  const theme = useTheme();
  const [amount, setAmount] = useState(1);
  const [batRuns, setBatRuns] = useState(0);

  const amounts =
    kind === 'penalty' ? [5] : kind === 'wide' || kind === 'no_ball' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={`${kindLabel(kind)} — how many runs?`}>
      <View style={styles.gap}>
        <View style={styles.row}>
          {amounts.map((n) => (
            <Pressable key={n} onPress={() => setAmount(n)}>
              <ThemedView
                type="backgroundSelected"
                style={[styles.chip, amount === n && { backgroundColor: theme.primary }]}>
                <ThemedText style={{ color: amount === n ? '#FFFFFF' : undefined }}>{n}</ThemedText>
              </ThemedView>
            </Pressable>
          ))}
        </View>

        {kind === 'no_ball' ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Runs off the bat (optional)
            </ThemedText>
            <View style={styles.row}>
              {[0, 1, 2, 3, 4, 6].map((n) => (
                <Pressable key={n} onPress={() => setBatRuns(n)}>
                  <ThemedView
                    type="backgroundSelected"
                    style={[styles.chip, batRuns === n && { backgroundColor: theme.accent }]}>
                    <ThemedText style={{ color: batRuns === n ? '#FFFFFF' : undefined }}>{n}</ThemedText>
                  </ThemedView>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Pressable
          onPress={() => {
            onConfirm(kind, amount, kind === 'no_ball' ? batRuns : undefined);
          }}>
          <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.confirm}>
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
              Record {kindLabel(kind)}
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

function kindLabel(kind: ExtraType): string {
  switch (kind) {
    case 'wide':
      return 'Wide';
    case 'no_ball':
      return 'No-ball';
    case 'bye':
      return 'Bye';
    case 'leg_bye':
      return 'Leg-bye';
    case 'penalty':
      return 'Penalty';
  }
}

const styles = StyleSheet.create({
  gap: {
    gap: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    width: 46,
    height: 42,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirm: {
    alignItems: 'center',
    borderRadius: Radius.medium,
    paddingVertical: 14,
  },
});
