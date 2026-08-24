import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { TeamRow } from '@/types/db';

export interface TeamDraft {
  name: string;
  short_name: string;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (draft: TeamDraft) => Promise<TeamRow | null>;
  initialTeam?: TeamRow | null;
  title?: string;
};

/** Create-team form in a bottom sheet — reused by Teams and the match wizard. */
export function TeamFormSheet({ visible, onClose, onSubmit, initialTeam, title = 'New team' }: Props) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    // Form fields reset when the sheet opens for a different team.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(initialTeam?.name ?? '');
    setShortName(initialTeam?.short_name ?? '');
    setError(null);
  }, [initialTeam, visible]);

  const reset = () => {
    setName('');
    setShortName('');
    setError(null);
  };

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Enter a team name (min 2 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    const created = await onSubmit({ name: name.trim(), short_name: shortName.trim() });
    setSaving(false);
    if (created) {
      reset();
      onClose();
    } else {
      setError('Could not save. Check your connection.');
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.gap}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Team name"
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
        />
        <TextInput
          value={shortName}
          onChangeText={(t) => setShortName(t.slice(0, 4))}
          placeholder="Short name (e.g. FAL)"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="characters"
          style={[styles.input, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
        />
        {error ? <ThemedText themeColor="danger" type="small">{error}</ThemedText> : null}
        <Pressable onPress={() => void submit()} disabled={saving}>
          <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.saveButton}>
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
              {saving ? 'Saving…' : title === 'Edit team' ? 'Update team' : 'Save team'}
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  gap: {
    gap: 14,
  },
  input: {
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  saveButton: {
    alignItems: 'center',
    borderRadius: Radius.medium,
    paddingVertical: 14,
    marginBottom: 4,
  },
});
