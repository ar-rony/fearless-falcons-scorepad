import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';

type EmptyStateProps = ViewProps & {
  icon?: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ icon = '🏏', title, message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <Animated.View entering={FadeInDown.duration(250)} style={styles.wrap}>
      <ThemedText style={styles.icon}>{icon}</ThemedText>
      <ThemedText type="smallBold">{title}</ThemedText>
      {message ? (
        <ThemedText themeColor="textSecondary" style={styles.message}>
          {message}
        </ThemedText>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <ThemedView type="backgroundSelected" style={styles.action}>
            <ThemedText type="smallBold" themeColor="primary">
              {actionLabel}
            </ThemedText>
          </ThemedView>
        </Pressable>
      ) : null}
      <View />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: Spacing.five,
    gap: Spacing.two,
  },
  icon: {
    fontSize: 40,
  },
  message: {
    textAlign: 'center',
    maxWidth: 280,
  },
  action: {
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
});
