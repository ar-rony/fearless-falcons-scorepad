import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';

import { Colors } from '@/constants/theme';
import { useEffectiveScheme } from '@/hooks/use-theme-mode';

type IoniconsName = NonNullable<ComponentProps<typeof Ionicons>['name']>;

const TABS: { name: string; title: string; icon: IoniconsName }[] = [
  { name: 'index', title: 'Home', icon: 'home-outline' },
  { name: 'matches', title: 'Matches', icon: 'trophy-outline' },
  { name: 'players', title: 'Players', icon: 'people-outline' },
  { name: 'teams', title: 'Teams', icon: 'shield-outline' },
  { name: 'settings', title: 'Settings', icon: 'settings-outline' },
];

export default function TabLayout() {
  const scheme = useEffectiveScheme();
  const colors = Colors[scheme];
  const { width } = useWindowDimensions();
  const isCompact = width < 600;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: !isCompact,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.backgroundElement,
          borderTopColor: colors.border,
        },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarAccessibilityLabel: tab.title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={tab.icon} size={size} color={color} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
