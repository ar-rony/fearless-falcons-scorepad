/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0A1628',
    background: '#F4F6FA',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E3EAF4',
    textSecondary: '#5B6572',
    // Fearless Falcons brand
    primary: '#1B3B6F',
    primarySoft: '#DCE7F7',
    onPrimary: '#FFFFFF',
    accent: '#C2410C',
    accentSoft: '#FDEADD',
    success: '#15803D',
    danger: '#DC2626',
    warning: '#B45309',
    border: '#D8E0EC',
  },
  dark: {
    text: '#F5F7FA',
    background: '#0A1220',
    backgroundElement: '#141F35',
    backgroundSelected: '#1E2C48',
    textSecondary: '#93A0B5',
    // Fearless Falcons brand
    primary: '#5B8AD4',
    primarySoft: '#1B2A47',
    onPrimary: '#0A1220',
    accent: '#FB923C',
    accentSoft: '#33200F',
    success: '#4ADE80',
    danger: '#F87171',
    warning: '#FBBF24',
    border: '#22304D',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
