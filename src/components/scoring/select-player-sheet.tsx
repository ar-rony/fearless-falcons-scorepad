import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';

/** Generic player picker sheet used for new batter / next bowler choices. */
export function SelectPlayerSheet({
  visible,
  title,
  candidates,
  resolveName,
  subtitleFor,
  disabledIds,
  onClose,
  onSelect,
}: {
  visible: boolean;
  title: string;
  /** Player ids available for selection. */
  candidates: string[];
  resolveName: (id: string) => string;
  subtitleFor?: (id: string) => string | undefined;
  disabledIds?: string[];
  onClose: () => void;
  onSelect: (playerId: string) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.list}>
        {candidates.map((id) => {
          const disabled = disabledIds?.includes(id);
          const subtitle = subtitleFor?.(id);
          return (
            <Pressable key={id} onPress={() => !disabled && onSelect(id)} disabled={disabled}>
              <ThemedView
                type="backgroundSelected"
                style={[styles.row, disabled && styles.disabled]}>
                <View style={styles.nameCol}>
                  <ThemedText>{resolveName(id)}</ThemedText>
                  {subtitle ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {subtitle}
                    </ThemedText>
                  ) : null}
                </View>
                {!disabled ? <ThemedText themeColor="primary">›</ThemedText> : null}
              </ThemedView>
            </Pressable>
          );
        })}
        {candidates.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            No players available.
          </ThemedText>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.two,
    maxHeight: 400,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.two + 6,
    borderRadius: Radius.small,
  },
  nameCol: {
    gap: 1,
  },
  disabled: {
    opacity: 0.35,
  },
});
