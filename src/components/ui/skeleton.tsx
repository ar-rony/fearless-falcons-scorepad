import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useTheme } from '@/hooks/use-theme';
import { Radius } from '@/constants/theme';

/** Skeleton loading placeholder with a soft pulse. */
export function Skeleton({ width, height = 16, radius = Radius.small }: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
}) {
  const theme = useTheme();
  const [visible, setVisible] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timer.current = setInterval(() => setVisible((v) => !v), 600);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  return (
    <View style={{ width: width ?? '100%', height }}>
      <Animated.View
        entering={FadeIn.duration(200)}
        exiting={undefined}
        style={[
          styles.skeleton,
          {
            backgroundColor: visible ? theme.backgroundSelected : theme.border,
            borderRadius: radius,
          },
        ]}
      />
    </View>
  );
}

/** Standard list skeleton: several rows of two-line placeholders. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.row]}>
          <Skeleton height={44} radius={Radius.medium} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    flex: 1,
    opacity: 0.7,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
  },
});
