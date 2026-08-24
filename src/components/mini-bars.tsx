import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type MiniBarsProps = {
  values: number[];
  labels?: string[];
  height?: number;
};

/** Minimal dependency-free bar chart for form/trend visualisation. */
export function MiniBars({ values, labels, height = 72 }: MiniBarsProps) {
  const theme = useTheme();
  const max = Math.max(1, ...values);
  return (
    <View style={[styles.row, { height }]}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          entering={FadeInDown.delay(i * 30).duration(200)}
          style={styles.barSlot}>
          <View
            style={[
              styles.bar,
              {
                height: Math.max(3, (v / max) * (height - 18)),
                backgroundColor:
                  v === max && v > 0
                    ? theme.primary
                    : v > 0
                      ? theme.backgroundSelected
                      : theme.border,
              },
            ]}
          />
          {labels?.[i] !== undefined ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              {labels[i]}
            </ThemedText>
          ) : null}
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  barSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    height: '100%',
  },
  bar: {
    width: '70%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  label: {
    fontSize: 10,
    lineHeight: 12,
  },
});
