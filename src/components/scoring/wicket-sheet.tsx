import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WICKET_LABELS, isRetirement, type WicketInfo, type WicketType } from '@/types/cricket';

/** A wicket as captured by the sheet before being recorded. */
export type WicketDraft = WicketInfo;

type Props = {
  visible: boolean;
  strikerId?: string;
  nonStrikerId?: string;
  /** Bowling XI to pick catchers/fielders from. */
  fielderCandidates: { id: string; name: string }[];
  resolveName: (id: string) => string;
  onClose: () => void;
  onConfirm: (wicket: WicketDraft) => void;
};

const DISMISSALS = Object.entries(WICKET_LABELS) as [WicketType, string][];

/** Fast wicket flow: pick dismissal → only relevant follow-ups → confirm. */
export function WicketSheet({
  visible,
  strikerId,
  nonStrikerId,
  fielderCandidates,
  resolveName,
  onClose,
  onConfirm,
}: Props) {
  const theme = useTheme();
  const [type, setType] = useState<WicketType>('bowled');
  const [dismissedId, setDismissedId] = useState<string>('');
  const [fielderId, setFielderId] = useState<string>('');
  const [runsCompleted, setRunsCompleted] = useState(0);

  const atCrease = useMemo(
    () => [strikerId, nonStrikerId].filter((x): x is string => !!x),
    [strikerId, nonStrikerId],
  );

  const reset = () => {
    setType('bowled');
    setDismissedId('');
    setFielderId('');
    setRunsCompleted(0);
  };

  const needsFielder =
    type === 'caught' || type === 'run_out' || type === 'stumped';
  const needsRuns = type === 'run_out';
  const canConfirm =
    (atCrease.length === 1 ? dismissedId === atCrease[0] : dismissedId.length > 0) &&
    (!needsFielder || fielderId.length > 0);

  const confirm = () => {
    if (!canConfirm) return;
    onConfirm({
      type,
      dismissedPlayerId: dismissedId || atCrease[0],
      fielderId: needsFielder && fielderId ? fielderId : undefined,
      runOutRuns: needsRuns ? runsCompleted : undefined,
    });
    reset();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="How was the batter out?">
      <View style={styles.gap}>
        <View style={styles.chipWrap}>
          {DISMISSALS.map(([value, label]) => {
            const active = value === type;
            return (
              <Pressable
                key={value}
                onPress={() => {
                  setType(value);
                  setDismissedId('');
                }}>
                <ThemedView
                  type="backgroundSelected"
                  style={[
                    styles.chip,
                    active && { backgroundColor: value === 'retired_hurt' ? theme.warning : theme.danger },
                  ]}>
                  <ThemedText type="small" style={{ color: active ? '#FFFFFF' : undefined }}>
                    {label}
                  </ThemedText>
                </ThemedView>
              </Pressable>
            );
          })}
        </View>

        {!isRetirement(type) ? (
          <>
            <ThemedText type="smallBold">
              {atCrease.length === 2 ? 'Which batter is out?' : 'Out:'}
            </ThemedText>
            <View style={styles.rowWrap}>
              {atCrease.map((id) => {
                const active = dismissedId === id || atCrease.length === 1;
                return (
                  <Pressable key={id} onPress={() => setDismissedId(id)}>
                    <ThemedView
                      type="backgroundSelected"
                      style={[styles.playerChip, active && dismissedId === id && { backgroundColor: theme.primary }]}>
                      <ThemedText
                        style={
                          active && dismissedId === id ? { color: theme.onPrimary } : undefined
                        }>
                        {resolveName(id)}
                      </ThemedText>
                    </ThemedView>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {needsFielder ? (
          <FielderPicker
            label={type === 'stumped' ? 'Who completed it? (keeper)' : type === 'caught' ? 'Who took the catch?' : 'Who effected the run-out?'}
            candidates={fielderCandidates}
            selectedId={fielderId}
            onSelect={setFielderId}
          />
        ) : null}

        {needsRuns ? (
          <View style={styles.runsRow}>
            {[0, 1, 2, 3].map((n) => (
              <Pressable key={n} onPress={() => setRunsCompleted(n)}>
                <ThemedView
                  type="backgroundSelected"
                  style={[styles.chip, runsCompleted === n && { backgroundColor: theme.primary }]}>
                  <ThemedText style={{ color: runsCompleted === n ? '#FFFFFF' : undefined }}>
                    {n} run{n === 1 ? '' : 's'}
                  </ThemedText>
                </ThemedView>
              </Pressable>
            ))}
          </View>
        ) : null}

        <Pressable onPress={confirm} disabled={!canConfirm}>
          <ThemedView lightColor={theme.danger} darkColor={theme.danger} style={[styles.confirmButton, !canConfirm && styles.disabled]}>
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
              Confirm wicket
            </ThemedText>
          </ThemedView>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

/** Fielder picker fed by the bowling XI from the parent screen. */
export function FielderPicker({
  label,
  candidates,
  selectedId,
  onSelect,
}: {
  label: string;
  candidates: { id: string; name: string }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.gapSmall}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={styles.rowWrap}>
        {candidates.map((c) => {
          const active = selectedId === c.id;
          return (
            <Pressable key={c.id} onPress={() => onSelect(c.id)}>
              <ThemedView
                type="backgroundSelected"
                style={[styles.chip, active && { backgroundColor: theme.primary }]}>
                <ThemedText type="small" style={{ color: active ? '#FFFFFF' : undefined }}>
                  {c.name}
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
    gap: 16,
  },
  gapSmall: {
    gap: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  playerChip: {
    borderRadius: Radius.medium,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  runsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  confirmButton: {
    alignItems: 'center',
    borderRadius: Radius.medium,
    paddingVertical: 14,
  },
  disabled: {
    opacity: 0.4,
  },
});
