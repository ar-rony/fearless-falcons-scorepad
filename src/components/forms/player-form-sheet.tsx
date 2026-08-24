import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PlayerRow, PlayerRole } from '@/types/db';

export interface PlayerDraft {
  name: string;
  role: PlayerRole;
  batting_style: 'right' | 'left';
  bowling_style: 'pace' | 'spin' | 'none';
}

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (draft: PlayerDraft) => Promise<PlayerRow | null>;
};

const ROLES: { value: PlayerRole; label: string }[] = [
  { value: 'batter', label: 'Batter' },
  { value: 'bowler', label: 'Bowler' },
  { value: 'all_rounder', label: 'All-rounder' },
  { value: 'keeper', label: 'Keeper' },
];

const BAT_STYLES = [
  { value: 'right' as const, label: 'Right-hand' },
  { value: 'left' as const, label: 'Left-hand' },
];

const BOWL_STYLES = [
  { value: 'none' as const, label: 'None' },
  { value: 'pace' as const, label: 'Pace' },
  { value: 'spin' as const, label: 'Spin' },
];

/** Create/edit player form in a bottom sheet — reused by Players and the match wizard. */
export function PlayerFormSheet({ visible, onClose, onSubmit }: Props) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [role, setRole] = useState<PlayerRole>('all_rounder');
  const [batting, setBatting] = useState<'right' | 'left'>('right');
  const [bowling, setBowling] = useState<'pace' | 'spin' | 'none'>('none');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setRole('all_rounder');
    setBatting('right');
    setBowling('none');
    setError(null);
  };

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Enter a name (min 2 characters).');
      return;
    }
    setSaving(true);
    setError(null);
    const created = await onSubmit({
      name: name.trim(),
      role,
      batting_style: batting,
      bowling_style: bowling,
    });
    setSaving(false);
    if (created) {
      reset();
      onClose();
    } else {
      setError('Could not save. Check your connection.');
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="New player">
      <View style={styles.gap}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Player name"
          placeholderTextColor={theme.textSecondary}
          style={[
            styles.input,
            { backgroundColor: theme.backgroundSelected, color: theme.text },
          ]}
        />

        <ChipRow label="Role" options={ROLES.map((r) => ({ value: r.value, label: r.label }))} value={role} onChange={(v) => setRole(v as PlayerRole)} />
        <ChipRow label="Batting" options={BAT_STYLES} value={batting} onChange={(v) => setBatting(v as 'right' | 'left')} />
        <ChipRow label="Bowling" options={BOWL_STYLES} value={bowling} onChange={(v) => setBowling(v as 'pace' | 'spin' | 'none')} />

        {error ? <ThemedText themeColor="danger" type="small">{error}</ThemedText> : null}

        <Pressable onPress={() => void submit()} disabled={saving}>
          <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.saveButton}>
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
              {saving ? 'Saving…' : 'Save player'}
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

function ChipRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.chipGroup}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.chipLabel}>
        {label}
      </ThemedText>
      <View style={styles.chipRow}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <Pressable key={opt.value} onPress={() => onChange(opt.value)}>
              <ThemedView
                type="backgroundSelected"
                style={[styles.chip, active && { backgroundColor: theme.primary }]}>
                <ThemedText
                  type="small"
                  style={{ color: active ? '#FFFFFF' : theme.text }}>
                  {opt.label}
                </ThemedText>
              </ThemedView>
            </Pressable>
          );
        })}
      </View>
    </View>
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
  chipGroup: {
    gap: 6,
  },
  chipLabel: {},
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  saveButton: {
    alignItems: 'center',
    borderRadius: Radius.medium,
    paddingVertical: 14,
    marginBottom: 4,
  },
});
