import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
};

/** Common screen chrome: safe area, max width and optional scrolling. */
export function Screen({ children, scroll = true, padded = true }: ScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <ThemedView style={styles.flex}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            padded && styles.padded,
            { paddingTop: insets.top + Spacing.two, paddingBottom: insets.bottom + Spacing.four },
          ]}
          keyboardShouldPersistTaps="handled">
          <View style={styles.max}>{children}</View>
        </ScrollView>
      ) : (
        <View
          style={[
            styles.flex,
            styles.content,
            padded && styles.padded,
            { paddingTop: insets.top + Spacing.two, paddingBottom: insets.bottom + Spacing.one },
          ]}>
          <View style={[styles.flex, styles.max]}>{children}</View>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  padded: {
    paddingHorizontal: Spacing.three,
  },
  max: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
  },
});
