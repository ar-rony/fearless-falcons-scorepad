import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { TeamFormSheet, type TeamDraft } from '@/components/forms/team-form-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAsyncData } from '@/hooks/use-async-data';
import * as db from '@/services/database';
import { describeError } from '@/services/database';

export default function TeamsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [formVisible, setFormVisible] = useState(false);
  const { data, loading, error, refresh } = useAsyncData(() => db.listTeams(), []);

  const createTeam = async (draft: TeamDraft) => {
    try {
      return await db.createTeam(draft);
    } catch {
      return null;
    }
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <ThemedText type="subtitle">Teams</ThemedText>
        <Pressable onPress={() => setFormVisible(true)}>
          <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.addButton}>
            <Ionicons name="shield-outline" size={15} color={theme.onPrimary} />
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              Add
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <EmptyState
          icon="📡"
          title="Couldn't load teams"
          message={describeError(error)}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon="🛡️"
          title="No teams yet"
          message="Create your first team to start scheduling matches."
          actionLabel="Create team"
          onAction={() => setFormVisible(true)}
        />
      ) : (
        (data ?? []).map((team) => (
          <Pressable key={team.id} onPress={() => router.push(`/teams/${team.id}`)}>
            <ThemedView type="backgroundElement" style={styles.teamRow}>
              <ThemedView
                lightColor={theme.primarySoft}
                darkColor={theme.primarySoft}
                style={styles.logo}>
                <ThemedText type="smallBold" themeColor="primary">
                  {team.short_name || initials(team.name)}
                </ThemedText>
              </ThemedView>
              <ThemedText numberOfLines={1} style={styles.teamName}>
                {team.name}
              </ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </ThemedView>
          </Pressable>
        ))
      )}

      <TeamFormSheet
        visible={formVisible}
        onClose={() => setFormVisible(false)}
        onSubmit={(draft) => createTeam(draft)}
      />
    </Screen>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 3)
    .join('')
    .toUpperCase();
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    padding: Spacing.two + 6,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamName: {
    flex: 1,
    fontWeight: '600',
  },
});
