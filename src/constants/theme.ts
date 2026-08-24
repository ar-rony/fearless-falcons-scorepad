/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#10231D',
    background: '#F3F6F2',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6F2DE',
    textSecondary: '#52635B',
    // Fearless Falcons brand
    primary: '#00563F',
    primarySoft: '#DDF2D2',
    onPrimary: '#FFFFFF',
    accent: '#59C414',
    accentSoft: '#E8F8D7',
    success: '#17823B',
    danger: '#DC2626',
    warning: '#B45309',
    border: '#CFDDD0',
  },
  dark: {
    text: '#F4F8F2',
    background: '#071B14',
    backgroundElement: '#0D3023',
    backgroundSelected: '#164C31',
    textSecondary: '#A8BBAE',
    // Fearless Falcons brand
    primary: '#65D11B',
    primarySoft: '#1B4A2A',
    onPrimary: '#071B14',
    accent: '#B8F52E',
    accentSoft: '#2A4B1B',
    success: '#63D38A',
    danger: '#F87171',
    warning: '#FBBF24',
    border: '#23513B',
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
