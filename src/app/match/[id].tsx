import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { BadgeUnlock } from '@/components/badge-unlock';
import { ConnectionBadge } from '@/components/connection-badge';
import { exportScorecardPdf } from '@/components/pdf/export-pdf';
import { buildScorecardHtml } from '@/components/pdf/scorecard-html';
import { ScorecardView } from '@/components/scorecard/scorecard-view';
import { BallTimeline } from '@/components/scoring/ball-timeline';
import { BattersStrip } from '@/components/scoring/batters-strip';
import { BowlerStrip } from '@/components/scoring/bowler-strip';
import { ExtrasSheet } from '@/components/scoring/extras-sheet';
import { ScoreGrid, type ExtraAction, type RunValue } from '@/components/scoring/score-grid';
import { ScoreHero } from '@/components/scoring/score-hero';
import { SelectPlayerSheet } from '@/components/scoring/select-player-sheet';
import { WicketSheet } from '@/components/scoring/wicket-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { ListSkeleton } from '@/components/ui/skeleton';
import { Radius, Spacing } from '@/constants/theme';
import { computeMatchResult } from '@/engine/scoring';
import { useLiveMatch } from '@/hooks/use-live-match';
import { useTheme } from '@/hooks/use-theme';
import { evaluateBadgesForMatch } from '@/services/badges';
import { describeError } from '@/services/database';
import type { ExtraType, MatchResult } from '@/types/cricket';

export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const match = useLiveMatch(id, true);

  const [wicketVisible, setWicketVisible] = useState(false);
  const [extrasKind, setExtrasKind] = useState<ExtraType | null>(null);
  /** Sheet opened by explicit user action (event handler, not an effect). */
  const [changeBowlerOpen, setChangeBowlerOpen] = useState(false);
  const [potmVisible, setPotmVisible] = useState(false);
  const [badgeAward, setBadgeAward] = useState<{ playerName: string; badgeName: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [addBatterOpen, setAddBatterOpen] = useState(false);
  const [abandonVisible, setAbandonVisible] = useState(false);
  const [abandonReason, setAbandonReason] = useState('');

  const badgesDoneRef = useRef<string[]>([]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const resolveName = useCallback(
    (playerId: string) => match.players[playerId]?.name ?? 'Unknown',
    [match.players],
  );

  const leaveAfter = async (action: () => Promise<void>) => {
    setActionBusy(true);
    try {
      await action();
      router.replace('/matches');
    } catch {
      Alert.alert('Action failed', 'Could not update this match. Please try again.');
    } finally {
      setActionBusy(false);
    }
  };

  const abandonMatch = () => {
    const reason = abandonReason.trim();
    if (!reason) {
      Alert.alert('Reason required', 'Enter a reason before abandoning the match.');
      return;
    }
    setAbandonVisible(false);
    void leaveAfter(() => match.stopMatch(reason));
  };

  const confirmCancel = () => {
    Alert.alert('Cancel match?', 'This will remove the match from upcoming matches.', [
      { text: 'Keep match', style: 'cancel' },
      { text: 'Cancel match', style: 'destructive', onPress: () => void leaveAfter(match.cancelMatch) },
    ]);
  };

  const confirmDelete = () => {
    Alert.alert('Archive match?', 'The match will move to the Archive section.', [
      { text: 'Keep match', style: 'cancel' },
      { text: 'Archive match', style: 'destructive', onPress: () => void leaveAfter(match.archiveMatch) },
    ]);
  };

  // Derived prompts: while the innings awaits personnel, the picker shows.
  const current = match.current;
  const battingCandidates = current ? battingXI(match) : [];
  const bowlingCandidates = current ? bowlingXI(match) : [];
  const unavailableBatters = current
    ? [
        current.nonStrikerId,
        ...Object.values(current.batters)
          .filter((b) => b.isOut || b.isRetired)
          .map((b) => b.id),
      ].filter((x): x is string => !!x)
    : [];
  // A bowler cannot bowl consecutive overs.
  const bowlerDisabled =
    current && current.awaitingNewOver && current.previousBowlerId
      ? [current.previousBowlerId]
      : [];

  // Evaluate badges once when the match completes on this device.
  useEffect(() => {
    const completed =
      match.match?.status === 'completed' &&
      match.innings.length === 2 &&
      match.innings.every((i) => i.status === 'completed');
    if (!completed || !match.match) return;
    const matchId = match.match.id;
    if (badgesDoneRef.current.includes(matchId)) return;
    badgesDoneRef.current.push(matchId);
    void evaluateBadgesForMatch(matchId, match.innings, match.match.player_of_match_id)
      .then(({ awards }) => {
        const first = awards[0];
        if (first) {
          setBadgeAward({
            playerName: resolveName(first.playerId),
            badgeName: first.badgeId.replace(/_/g, ' ').toUpperCase(),
          });
        }
      })
      .catch(() => undefined);
  }, [match.match?.status, match.match?.id, match.innings, match.match, resolveName]);

  const result: MatchResult | null = useMemo(() => {
    if (
      !match.match ||
      match.innings.length < 2 ||
      !match.innings.every((i) => i.status === 'completed')
    ) {
      return null;
    }
    return computeMatchResult({
      config: {
        matchId: id,
        oversLimit: match.oversLimit,
        teamAId: match.match.team_a_id,
        teamBId: match.match.team_b_id,
      },
      innings: match.innings,
    });
  }, [id, match.match, match.innings, match.oversLimit]);

  const recordRun = (runs: RunValue) => match.record({ runsOffBat: runs });
  const recordQuickExtra = (action: ExtraAction) =>
    match.record({ runsOffBat: 0, extraType: action, extraRuns: 1 });

  const downloadPdf = async () => {
    if (!match.match) return;
    setPdfBusy(true);
    try {
      const m = match.match;
      const tossText =
        m.toss_winner_id && m.toss_decision
          ? `${resolveNameOrTeam(m.toss_winner_id)} won the toss and elected to ${m.toss_decision}`
          : null;
      const html = buildScorecardHtml({
        matchTitle: `${m.team_a.name} vs ${m.team_b.name}`,
        venue: m.venue,
        oversLimit: m.overs_limit,
        toss: tossText,
        resultText:
          m.result_text ??
          (result ? `${teamNameOf(result.winnerTeamId)} ${result.text}` : null),
        playerOfMatchName: m.player_of_match_id ? resolveName(m.player_of_match_id) : null,
        states: match.innings,
        resolveName,
        dateText: formatDate(m.started_at ?? m.completed_at ?? m.created_at),
      });
      await exportScorecardPdf(html);
    } catch {
      // Sharing cancelled or unavailable — non-fatal.
    } finally {
      setPdfBusy(false);
    }
  };

  const teamNameOf = (teamId?: string | null): string => {
    if (!match.match || !teamId) return '';
    return teamId === match.match.team_b_id
      ? match.match.team_b.name
      : match.match.team_a.name;
  };
  const resolveNameOrTeam = (tid: string): string =>
    tid === match.match?.team_a_id || tid === match.match?.team_b_id
      ? teamNameOf(tid)
      : resolveName(tid);

  // ------------------------------------------------------------- render --

  if (match.loading) {
    return (
      <Screen scroll={false}>
        <ListSkeleton rows={5} />
      </Screen>
    );
  }

  if (match.error && !match.match) {
    return (
      <Screen>
        <EmptyState icon="⚠️" title="Match unavailable" message={describeError(match.error)} actionLabel="Go back" onAction={goBack} />
      </Screen>
    );
  }

  if (!match.match) {
    return (
      <Screen>
        <EmptyState icon="🔍" title="Match not found" message="This match may have been removed." actionLabel="Go back" onAction={goBack} />
      </Screen>
    );
  }

  const m = match.match;
  const headerTitle = `${m.team_a.short_name || m.team_a.name} v ${m.team_b.short_name || m.team_b.name}`;
  const inningsRowsCount = match.inningsRows.length;

  const needsStartFirst = inningsRowsCount === 0;
  const needsStartSecond = inningsRowsCount === 1 && match.innings[0]?.status === 'completed';

  return (
    <Screen>
      {/* Header */}
      <View style={styles.headerRow}>
        <Pressable onPress={goBack} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.headerTitle}>
          {headerTitle}
        </ThemedText>
        <ConnectionBadge status={match.connection} />
      </View>

      {!actionBusy ? (
        <View style={styles.actionsRow}>
          {m.status === 'live' ? (
            <Pressable onPress={() => setAbandonVisible(true)}>
              <ThemedView type="backgroundSelected" style={styles.actionButton}>
                <Ionicons name="stop-circle-outline" size={16} color={theme.danger} />
                <ThemedText type="smallBold" themeColor="danger">Abandon match</ThemedText>
              </ThemedView>
            </Pressable>
          ) : null}
          {m.status === 'upcoming' ? (
            <Pressable onPress={confirmCancel}>
              <ThemedView type="backgroundSelected" style={styles.actionButton}>
                <Ionicons name="close-circle-outline" size={16} color={theme.danger} />
                <ThemedText type="smallBold" themeColor="danger">Cancel match</ThemedText>
              </ThemedView>
            </Pressable>
          ) : null}
          <Pressable onPress={confirmDelete}>
            <ThemedView type="backgroundSelected" style={styles.actionButton}>
              <Ionicons name="trash-outline" size={16} color={theme.danger} />
              <ThemedText type="smallBold" themeColor="danger">Archive</ThemedText>
            </ThemedView>
          </Pressable>
        </View>
      ) : null}

      {needsStartFirst || needsStartSecond ? (
        <View style={styles.centerBlock}>
          <ThemedText type="subtitle" style={styles.centerText}>
            {needsStartFirst ? 'Ready for the first ball' : 'Second innings'}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            {needsStartFirst
              ? `${m.toss_winner_id ? `${resolveNameOrTeam(m.toss_winner_id)} won the toss and will ${m.toss_decision === 'bat' ? 'bat' : 'bowl'} first.` : ''}`
              : `Target: ${(match.innings[0]?.runs ?? 0) + 1}`}
          </ThemedText>
          <Pressable onPress={match.startInnings}>
            <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.primaryButton}>
              <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
                {needsStartFirst ? 'Start Match' : 'Start Second Innings'}
              </ThemedText>
            </ThemedView>
          </Pressable>
        </View>
      ) : current ? (
        <>
          {/* LIVE SCORING */}
          <ScoreHero innings={current} oversLimit={match.oversLimit} />

          <BattersStrip
            innings={current}
            resolveName={resolveName}
            onSwapStrike={match.swapStrike}
            onAddBatter={() => setAddBatterOpen(true)}
          />

          <BowlerStrip
            bowlerId={current.bowlerId}
            bowlerFigures={current.bowlerId ? current.bowlers[current.bowlerId] : undefined}
            resolveName={resolveName}
            awaitingBowler={current.awaitingNewBowler}
            onChange={() => setChangeBowlerOpen(true)}
          />

          <BallTimeline balls={[...current.timeline].slice(-9)} />

          <ScoreGrid
            enabled={!current.awaitingNewBatter && !current.awaitingNewBowler && !actionBusy}
            onRun={(r) => recordRun(r)}
            onExtra={(a) => recordQuickExtra(a)}
            onExtraLong={(a) => setExtrasKind(a)}
            onWicket={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
              setWicketVisible(true);
            }}
          />

          {match.canUndo ? (
            <Pressable onPress={match.undo}>
              <View style={styles.undoRow}>
                <Ionicons name="arrow-undo" size={16} color={theme.textSecondary} />
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Undo last ball
                </ThemedText>
              </View>
            </Pressable>
          ) : null}
        </>
      ) : (
        /* COMPLETED / VIEW */
        <View style={styles.gap}>
          {result || m.result_text ? (
            <ThemedView lightColor={theme.primarySoft} darkColor={theme.primarySoft} style={styles.resultBanner}>
              <ThemedText type="smallBold" themeColor="primary" style={styles.centerText}>
                {m.result_text ?? (result ? `${teamNameOf(result.winnerTeamId)} ${result.text}` : '')}
              </ThemedText>
            </ThemedView>
          ) : null}

          <ScorecardView states={match.innings} resolveName={resolveName} />

          <View style={styles.gapSmall}>
            {!m.player_of_match_id ? (
              <Pressable onPress={() => setPotmVisible(true)}>
                <ThemedView type="backgroundSelected" style={styles.secondaryButton}>
                  <ThemedText type="smallBold" themeColor="primary">
                    Set Player of the Match
                  </ThemedText>
                </ThemedView>
              </Pressable>
            ) : null}
            {m.player_of_match_id ? (
              <ThemedText type="small" themeColor="textSecondary">
                Player of the Match: <ThemedText type="smallBold">{resolveName(m.player_of_match_id)}</ThemedText>
              </ThemedText>
            ) : null}

            <Pressable onPress={() => void downloadPdf()} disabled={pdfBusy}>
              <ThemedView lightColor={theme.primary} darkColor={theme.primary} style={styles.secondaryButtonSolid}>
                <Ionicons name="download-outline" size={16} color={theme.onPrimary} />
                <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
                  {pdfBusy ? 'Preparing PDF…' : 'Download PDF scorecard'}
                </ThemedText>
              </ThemedView>
            </Pressable>
          </View>
        </View>
      )}

      {/* Sheets */}
      <WicketSheet
        visible={wicketVisible}
        strikerId={current?.strikerId}
        nonStrikerId={current?.nonStrikerId}
        fielderCandidates={bowlingXI(match).map((pid) => ({ id: pid, name: resolveName(pid) }))}
        resolveName={resolveName}
        onClose={() => setWicketVisible(false)}
        onConfirm={(wicket) => {
          match.record({ runsOffBat: 0, wicket });
          setWicketVisible(false);
        }}
      />

      {extrasKind !== null ? (
        <ExtrasSheet
          visible
          kind={extrasKind}
          onClose={() => setExtrasKind(null)}
          onConfirm={(kind, amount, runsOffBat) => {
            match.record({ runsOffBat: runsOffBat ?? 0, extraType: kind, extraRuns: amount });
            setExtrasKind(null);
          }}
        />
      ) : null}

      {/* Derived prompts — shown while the innings awaits a selection. */}
      {current?.awaitingNewBatter ? (
        <SelectPlayerSheet
          visible
          title={current?.strikerId && !current.nonStrikerId ? 'Select opening batter' : 'Select new batter'}
          candidates={battingCandidates.filter((pid) => !unavailableBatters.includes(pid) && pid !== current?.strikerId)}
          resolveName={resolveName}
          onClose={() => undefined}
          onSelect={(pid) => match.chooseNewBatter(pid)}
        />
      ) : null}

      {current?.awaitingNewBowler ? (
        <SelectPlayerSheet
          visible
          title="Select next bowler"
          candidates={bowlingCandidates}
          disabledIds={bowlerDisabled}
          resolveName={resolveName}
          subtitleFor={bowlerSubtitle}
          onClose={() => undefined}
          onSelect={(pid) => match.chooseBowler(pid)}
        />
      ) : null}

      {addBatterOpen && current && !current.awaitingNewBatter ? (
        <SelectPlayerSheet
          visible
          title="Add batter"
          candidates={battingCandidates.filter((pid) => !unavailableBatters.includes(pid))}
          resolveName={resolveName}
          onClose={() => setAddBatterOpen(false)}
          onSelect={(pid) => {
            match.chooseNewBatter(pid);
            setAddBatterOpen(false);
          }}
        />
      ) : null}

      {changeBowlerOpen && current && !current.awaitingNewBowler ? (
        <SelectPlayerSheet
          visible
          title="Change bowler"
          candidates={bowlingCandidates}
          resolveName={resolveName}
          subtitleFor={bowlerSubtitle}
          onClose={() => setChangeBowlerOpen(false)}
          onSelect={(pid) => {
            match.chooseBowler(pid);
            setChangeBowlerOpen(false);
          }}
        />
      ) : null}

      {potmVisible ? (
        <SelectPlayerSheet
          visible
          title="Player of the Match"
          candidates={Object.keys(match.players)}
          resolveName={resolveName}
          onClose={() => setPotmVisible(false)}
          onSelect={(pid) => {
            void match.setPlayerOfMatch(pid);
            setPotmVisible(false);
          }}
        />
      ) : null}

      <BadgeUnlock award={badgeAward} onDone={() => setBadgeAward(null)} />

      <BottomSheet
        visible={abandonVisible}
        onClose={() => setAbandonVisible(false)}
        title="Abandon live match">
        <ThemedText type="small" themeColor="textSecondary" style={styles.sheetMessage}>
          Scoring will stop and this match will move to Archive.
        </ThemedText>
        <TextInput
          value={abandonReason}
          onChangeText={setAbandonReason}
          placeholder="Reason for abandoning the match"
          placeholderTextColor={theme.textSecondary}
          multiline
          style={[styles.reasonInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
        />
        <Pressable onPress={abandonMatch} disabled={actionBusy}>
          <ThemedView lightColor={theme.danger} darkColor={theme.danger} style={styles.abandonButton}>
            <ThemedText style={{ color: theme.onPrimary, fontWeight: '700' }}>
              Abandon match
            </ThemedText>
          </ThemedView>
        </Pressable>
      </BottomSheet>
    </Screen>
  );

  function bowlerSubtitle(pid: string): string | undefined {
    const cur = match.current;
    if (!cur) return undefined;
    const b = cur.bowlers[pid];
    if (!b) return undefined;
    const overs = `${Math.floor(b.legalBalls / 6)}.${b.legalBalls % 6}`;
    return `${overs} ov · ${b.wickets}/${b.runsConceded}`;
  }
}

function battingXI(match: ReturnType<typeof useLiveMatch>): string[] {
  const current = match.current;
  if (!current) return [];
  return Object.keys(match.players).filter(
    (pid) => match.playerTeams[pid] === current.battingTeamId,
  );
}

function bowlingXI(match: ReturnType<typeof useLiveMatch>): string[] {
  const current = match.current;
  if (!current) return [];
  return Object.keys(match.players).filter(
    (pid) => match.playerTeams[pid] === current.bowlingTeamId,
  );
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  return iso.slice(0, 10);
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  headerTitle: {
    flex: 1,
  },
  centerBlock: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
  centerText: {
    textAlign: 'center',
  },
  primaryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: Spacing.three - 4,
    borderRadius: Radius.medium,
  },
  secondaryButtonSolid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.medium,
  },
  sheetMessage: {
    marginBottom: Spacing.two,
  },
  reasonInput: {
    minHeight: 88,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
    marginBottom: Spacing.two,
  },
  abandonButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
  },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one * 2,
    paddingVertical: Spacing.one,
  },
  gap: {
    gap: Spacing.three,
  },
  gapSmall: {
    gap: Spacing.two,
  },
  resultBanner: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
  },
});
