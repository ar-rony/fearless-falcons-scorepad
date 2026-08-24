import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { PlayerFormSheet } from '@/components/forms/player-form-sheet';
import { TeamFormSheet } from '@/components/forms/team-form-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import * as db from '@/services/database';
import { describeError } from '@/services/database';
import { MATCH_FORMATS } from '@/types/cricket';
import type { PlayerRow, TeamRow } from '@/types/db';

type Step = 'teams' | 'format' | 'xi' | 'toss';

const STEPS: { key: Step; label: string }[] = [
  { key: 'teams', label: 'Teams' },
  { key: 'format', label: 'Format' },
  { key: 'xi', label: 'Playing XI' },
  { key: 'toss', label: 'Toss' },
];

export default function NewMatchScreen() {
  const router = useRouter();
  const theme = useTheme();

  const [step, setStep] = useState<Step>('teams');
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');
  const [overs, setOvers] = useState(20);
  const [venue, setVenue] = useState('');

  const [rosterA, setRosterA] = useState<PlayerRow[]>([]);
  const [rosterB, setRosterB] = useState<PlayerRow[]>([]);
  const [selected, setSelected] = useState<Record<string, 'a' | 'b'>>({});

  const [tossWinner, setTossWinner] = useState<'a' | 'b'>('a');
  const [tossDecision, setTossDecision] = useState<'bat' | 'bowl'>('bat');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [teamSheetVisible, setTeamSheetVisible] = useState(false);
  const [playerSheetFor, setPlayerSheetFor] = useState<'a' | 'b' | null>(null);

  useEffect(() => {
    void db
      .listTeams()
      .then(setTeams)
      .catch((err) => setError(describeError(err)));
  }, []);

  // Load rosters once both teams are picked.
  useEffect(() => {
    if (!teamAId || !teamBId) return;
    void Promise.all([db.listTeamPlayers(teamAId), db.listTeamPlayers(teamBId)]).then(
      ([a, b]) => {
        setRosterA(a);
        setRosterB(b);
      },
    );
  }, [teamAId, teamBId]);

  const counts = useMemo(() => {
    let a = 0;
    let b = 0;
    for (const side of Object.values(selected)) {
      if (side === 'a') a += 1;
      else b += 1;
    }
    return { a, b };
  }, [selected]);

  const canAdvance =
    (step === 'teams' &&
      !!teamAId &&
      !!teamBId &&
      teamAId !== teamBId) ||
    step === 'format' ||
    (step === 'xi' && counts.a >= 2 && counts.b >= 2) ||
    step === 'toss';

  const advance = () => {
    if (!canAdvance) return;
    if (step === 'teams') setStep('format');
    else if (step === 'format') setStep('xi');
    else if (step === 'xi') setStep('toss');
  };

  const back = () => {
    if (step === 'format') setStep('teams');
    else if (step === 'xi') setStep('format');
    else if (step === 'toss') setStep('xi');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const startMatch = async () => {
    setCreating(true);
    setError(null);
    try {
      const match = await db.createMatch({
        team_a_id: teamAId,
        team_b_id: teamBId,
        overs_limit: overs,
        venue,
        toss_winner_id: tossWinner === 'a' ? teamAId : teamBId,
        toss_decision: tossDecision,
      });
      await db.setPlayingXI(
        match.id,
        Object.entries(selected).map(([player_id, side]) => ({
          match_id: match.id,
          player_id,
          team_id: side === 'a' ? teamAId : teamBId,
        })),
      );
      router.replace(`/match/${match.id}`);
    } catch (err) {
      setError(describeError(err));
      setCreating(false);
    }
  };

  const createTeamInline = async (draft: { name: string; short_name: string }) => {
    try {
      return await db.createTeam(draft);
    } catch {
      return null;
    }
  };

  const createdTeam = (team: TeamRow | null, side: 'a' | 'b') => {
    if (!team) return;
    setTeams((prev) => [...prev, team].sort((x, y) => x.name.localeCompare(y.name)));
    if (side === 'a') setTeamAId(team.id);
    else setTeamBId(team.id);
  };

  const createPlayerInline = async (draft: Parameters<typeof db.createPlayer>[0]) => {
    try {
      const player = await db.createPlayer(draft);
      const side = playerSheetFor;
      if (side && player) {
        const teamId = side === 'a' ? teamAId : teamBId;
        await db.addPlayerToTeam(teamId, player.id);
        if (side === 'a') setRosterA((prev) => [...prev, player]);
        else setRosterB((prev) => [...prev, player]);
        setSelected((prev) => ({ ...prev, [player.id]: side }));
      }
      return player;
    } catch {
      return null;
    }
  };

  const toggle = (playerId: string, side: 'a' | 'b') => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[playerId] === side) delete next[playerId];
      else next[playerId] = side;
      return next;
    });
  };

  const teamName = (side: 'a' | 'b') =>
    teams.find((t) => t.id === (side === 'a' ? teamAId : teamBId))?.name ?? '';

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Spacing.four, paddingBottom: Spacing.six },
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Pressable onPress={back} hitSlop={8}>
            <Ionicons name="close" size={26} color={theme.text} />
          </Pressable>
          <ThemedText type="default" style={styles.heading}>
            New Match
          </ThemedText>
        </View>

        <View style={styles.stepper}>
          {STEPS.map((s, i) => {
            const activeIndex = STEPS.findIndex((x) => x.key === step);
            const done = i < activeIndex;
            const active = s.key === step;
            return (
              <View key={s.key} style={styles.stepItem}>
                <View
                  style={[
                    styles.stepDot,
                    { backgroundColor: done || active ? theme.primary : theme.border },
                  ]}>
                  <ThemedText style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '700' }}>
                    {i + 1}
                  </ThemedText>
                </View>
                <ThemedText
                  type="small"
                  themeColor={active ? 'text' : 'textSecondary'}>
                  {s.label}
                </ThemedText>
              </View>
            );
          })}
        </View>

        {step === 'teams' && (
          <View style={styles.section}>
            <SidePicker
              label="Team A"
              sides={teams.map((t) => ({ id: t.id, name: t.name }))}
              value={teamAId}
              onChange={setTeamAId}
              onCreate={() => setTeamSheetVisible(true)}
            />
            <SidePicker
              label="Team B"
              sides={teams.map((t) => ({ id: t.id, name: t.name }))}
              value={teamBId}
              onChange={(id) => setTeamBId(id)}
              onCreate={() => setTeamSheetVisible(true)}
            />
            <TextInput
              value={venue}
              onChangeText={setVenue}
              placeholder="Venue (optional)"
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
            />
          </View>
        )}

        {step === 'format' && (
          <View style={styles.section}>
            <View style={styles.formatRow}>
              {MATCH_FORMATS.map((f) => (
                <Choice key={f.label} active={overs === f.overs} onPress={() => setOvers(f.overs)}>
                  {f.label}
                </Choice>
              ))}
            </View>
            <View style={styles.formatRow}>
              {[5, 8, 12, 15, 25, 30, 40].map((n) => (
                <Choice key={n} active={overs === n} onPress={() => setOvers(n)}>
                  {n}ov
                </Choice>
              ))}
            </View>
            <View style={styles.customRow}>
              <ThemedText type="small">Custom:</ThemedText>
              {[1, 2, 3, 4, 6, 7, 9, 16].map((n) => (
                <Choice key={n} small active={overs === n} onPress={() => setOvers(n)}>
                  {n}
                </Choice>
              ))}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Selected: {overs} overs
            </ThemedText>
          </View>
        )}

        {step === 'xi' && (
          <View style={styles.section}>
            <XIPicker
              title={teamName('a') || 'Team A'}
              roster={rosterA}
              selectedIds={Object.entries(selected).filter(([, s]) => s === 'a').map(([id]) => id)}
              onToggle={(id) => toggle(id, 'a')}
              onAddPlayer={() => setPlayerSheetFor('a')}
            />
            <XIPicker
              title={teamName('b') || 'Team B'}
              roster={rosterB}
              selectedIds={Object.entries(selected).filter(([, s]) => s === 'b').map(([id]) => id)}
              onToggle={(id) => toggle(id, 'b')}
              onAddPlayer={() => setPlayerSheetFor('b')}
            />
            <ThemedText type="small" themeColor={counts.a >= 2 && counts.b >= 2 ? 'textSecondary' : 'danger'}>
              Select at least 2 players per team ({counts.a} vs {counts.b})
            </ThemedText>
          </View>
        )}

        {step === 'toss' && (
          <View style={styles.section}>
            <ThemedText type="smallBold">Who won the toss?</ThemedText>
            <View style={styles.formatRow}>
              <Choice active={tossWinner === 'a'} onPress={() => setTossWinner('a')}>
                {teamName('a') || 'Team A'}
              </Choice>
              <Choice active={tossWinner === 'b'} onPress={() => setTossWinner('b')}>
                {teamName('b') || 'Team B'}
              </Choice>
            </View>
            <ThemedText type="smallBold">And elected to…</ThemedText>
            <View style={styles.formatRow}>
              <Choice active={tossDecision === 'bat'} onPress={() => setTossDecision('bat')}>
                Bat first
              </Choice>
              <Choice active={tossDecision === 'bowl'} onPress={() => setTossDecision('bowl')}>
                Bowl first
              </Choice>
            </View>
          </View>
        )}

        {error ? <ThemedText themeColor="danger">{error}</ThemedText> : null}

        <View style={styles.footerRow}>
          {step !== 'teams' ? (
            <Pressable onPress={back}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Back
              </ThemedText>
            </Pressable>
          ) : (
            <View />
          )}
          {step === 'toss' ? (
            <Pressable onPress={() => void startMatch()} disabled={creating}>
              <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.primaryButton}>
                <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
                  {creating ? 'Starting…' : 'Start Match'}
                </ThemedText>
              </ThemedView>
            </Pressable>
          ) : (
            <Pressable onPress={advance} disabled={!canAdvance}>
              <ThemedView
                lightColor={canAdvance ? theme.primary : theme.border}
                darkColor={canAdvance ? theme.primary : theme.border}
                style={styles.primaryButton}>
                <ThemedText
                  style={{
                    color: canAdvance ? theme.onPrimary : theme.textSecondary,
                    fontWeight: '700',
                  }}>
                  Continue
                </ThemedText>
              </ThemedView>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <TeamFormSheet
        visible={teamSheetVisible}
        onClose={() => setTeamSheetVisible(false)}
        onSubmit={async (draft) => {
          const created = await createTeamInline(draft);
          createdTeam(created, teamAId && !teamBId ? 'b' : 'a');
          return created;
        }}
      />

      <PlayerFormSheet
        visible={playerSheetFor !== null}
        onClose={() => setPlayerSheetFor(null)}
        onSubmit={async (draft) => createPlayerInline(draft)}
      />
    </ThemedView>
  );
}

function SidePicker({
  label,
  sides,
  value,
  onChange,
  onCreate,
}: {
  label: string;
  sides: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  onCreate: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.pickerBlock}>
      <View style={styles.sideHeaderRow}>
        <ThemedText type="smallBold">{label}</ThemedText>
        <Pressable onPress={onCreate}>
          <ThemedText type="smallBold" themeColor="primary">
            + New team
          </ThemedText>
        </Pressable>
      </View>
      {sides.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No teams yet — create one above.
        </ThemedText>
      ) : (
        <View style={styles.chipWrap}>
          {sides.map((t) => {
            const active = t.id === value;
            return (
              <Pressable key={t.id} onPress={() => onChange(t.id)}>
                <ThemedView
                  type="backgroundElement"
                  style={[styles.teamChip, active && { backgroundColor: theme.primary }]}>
                  <ThemedText
                    type="small"
                    style={{ color: active ? theme.onPrimary : theme.text, fontWeight: '600' }}
                    numberOfLines={1}>
                    {t.name}
                  </ThemedText>
                </ThemedView>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Choice({
  children,
  active,
  onPress,
  small,
}: {
  children: React.ReactNode;
  active: boolean;
  onPress: () => void;
  small?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress}>
      <ThemedView
        type="backgroundElement"
        style={[
          styles.choice,
          small && styles.choiceSmall,
          active && { backgroundColor: theme.primary },
        ]}>
        <ThemedText
          type={small ? 'small' : 'smallBold'}
          style={{ color: active ? theme.onPrimary : theme.text }}>
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

function XIPicker({
  title,
  roster,
  selectedIds,
  onToggle,
  onAddPlayer,
}: {
  title: string;
  roster: PlayerRow[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onAddPlayer: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.pickerBlock}>
      <View style={styles.sideHeaderRow}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {title}
        </ThemedText>
        <Pressable onPress={onAddPlayer}>
          <ThemedText type="smallBold" themeColor="accent">
            + Quick add
          </ThemedText>
        </Pressable>
      </View>
      {roster.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          This squad is empty. Use “Quick add” to insert players without leaving this screen.
        </ThemedText>
      ) : (
        roster.map((p) => {
          const idx = selectedIds.indexOf(p.id);
          const checked = idx >= 0;
          return (
            <Pressable key={p.id} onPress={() => onToggle(p.id)}>
              <ThemedView
                type="backgroundSelected"
                style={[styles.xiRow, checked && { borderColor: theme.primary }]}>
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={checked ? theme.primary : theme.textSecondary}
                />
                <ThemedText style={styles.xiName}>{p.name}</ThemedText>
                {checked ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    #{idx + 1}
                  </ThemedText>
                ) : null}
              </ThemedView>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
  },
  stepper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  input: {
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  pickerBlock: {
    gap: Spacing.two,
  },
  sideHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  teamChip: {
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 220,
  },
  formatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  customRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.one * 2,
  },
  choice: {
    borderRadius: Radius.medium,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 56,
    alignItems: 'center',
  },
  choiceSmall: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 36,
  },
  xiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two + 4,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  xiName: {
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  primaryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three - 4,
    borderRadius: Radius.medium,
    minWidth: 120,
    alignItems: 'center',
  },
});
