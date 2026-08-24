import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEffectiveScheme } from '@/hooks/use-theme-mode';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const backgroundColor = scheme === 'dark' ? darkColor : lightColor;

  return <View style={[{ backgroundColor: backgroundColor ?? theme[type ?? 'background'] }, style]} {...otherProps} />;
}
