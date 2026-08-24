/**
 * Live match controller: owns the engine state for one match, mirrors it to
 * AsyncStorage instantly (offline-first), enqueues idempotent server writes,
 * and merges realtime updates from other devices.
 *
 * Batter/bowler selections are NOT stored separately — they are recovered on
 * replay from the personnel recorded on each delivery (see scoring.replay),
 * so the delivery log alone reproduces the exact match state everywhere.
 */
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
    applyDelivery,
    completeInnings,
    computeMatchResult,
    createInnings,
    isInningsOversComplete,
    replayInnings,
    setBowler,
    setNewBatter,
    swapStrike as swapStrikeEngine,
} from '../engine/scoring';
import type { MatchSummary } from '../services/database';
import * as db from '../services/database';
import { recordFromRow, rowFromRecord } from '../services/delivery-mapping';
import { StorageKeys, getJson, newId, setJson } from '../services/local-store';
import { enqueueOp, subscribeToMatch, type ConnectionStatus } from '../services/sync';
import type {
    DeliveryInput,
    DeliveryRecord,
    InningsState,
    MatchResult,
} from '../types/cricket';
import type { InningsRow, MatchRow, PlayerRow } from '../types/db';

export interface LiveMatchController {
  loading: boolean;
  error: string | null;
  match: MatchSummary | null;
  /** Engine state per started innings, indexed innings number − 1. */
  innings: InningsState[];
  current: InningsState | null;
  players: Record<string, PlayerRow>;
  /** Playing-XI team membership per player id. */
  playerTeams: Record<string, string>;
  oversLimit: number;
  connection: ConnectionStatus;
  inningsRows: InningsRow[];
  canUndo: boolean;

  startInnings: () => void;
  record: (input: DeliveryInput) => void;
  undo: () => void;
  chooseNewBatter: (playerId: string) => void;
  chooseBowler: (playerId: string) => void;
  setPlayerOfMatch: (playerId: string) => Promise<void>;
  swapStrike: () => void;
  stopMatch: (reason: string) => Promise<void>;
  cancelMatch: () => Promise<void>;
  archiveMatch: () => Promise<void>;
  deleteMatch: () => Promise<void>;
}

function battingFirstOf(match: MatchSummary): string {
  if (!match.toss_winner_id || !match.toss_decision) return match.team_a_id;
  if (match.toss_decision === 'bat') return match.toss_winner_id;
  return match.toss_winner_id === match.team_a_id ? match.team_b_id : match.team_a_id;
}

function otherTeam(match: MatchSummary, teamId: string): string {
  return teamId === match.team_a_id ? match.team_b_id : match.team_a_id;
}

function teamNameOf(id: string | null | undefined, m: MatchSummary): string {
  if (!id) return '';
  return id === m.team_b_id ? m.team_b.name : m.team_a.name;
}

export function useLiveMatch(matchId: string, scorer: boolean): LiveMatchController {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [inningsRows, setInningsRows] = useState<InningsRow[]>([]);
  const [innings, setInnings] = useState<InningsState[]>([]);
  const [players, setPlayers] = useState<Record<string, PlayerRow>>({});
  const [playerTeams, setPlayerTeams] = useState<Record<string, string>>({});
  const [connection, setConnection] = useState<ConnectionStatus>('syncing');
  const [canUndo, setCanUndo] = useState(false);

  const eventsRef = useRef<DeliveryRecord[]>([]);
  const rowsRef = useRef<InningsRow[]>([]);
  const hydratedRef = useRef(false);

  const oversLimit = useMemo(() => Number(match?.overs_limit ?? 20), [match]);

  // ------------------------------------------------------------- rebuild --
  const rebuild = useCallback(
    (rows: InningsRow[], events: DeliveryRecord[], limit: number): InningsState[] => {
      const states: InningsState[] = [];
      for (const row of rows) {
        let base = createInnings({
          number: row.number,
          battingTeamId: row.batting_team_id,
          bowlingTeamId: row.bowling_team_id,
          target: row.target ?? undefined,
        });
        base.status = 'in_progress';
        base = replayInnings(base, events.filter((e) => e.inningsNo === row.number));
        if (row.status === 'completed') base.status = 'completed';
        else if (isInningsOversComplete(base, limit)) base = completeInnings(base);
        // Keep persisted target authoritative for the chase display.
        if (row.number === 2 && row.target !== null) base.target = row.target;
        states.push(base);
      }
      return states;
    },
    [],
  );

  const persistCache = useCallback(async () => {
    await setJson(StorageKeys.matchEvents(matchId), eventsRef.current);
    setCanUndo(eventsRef.current.length > 0);
  }, [matchId]);

  // ------------------------------------------------------------ hydrate --
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setLoading(true);
      setError(null);
      try {
        const cached = await getJson<DeliveryRecord[]>(StorageKeys.matchEvents(matchId));
        if (!cancelled && cached) {
          eventsRef.current = cached;
          setCanUndo(cached.length > 0);
        }

        const summary = await db.getMatch(matchId).catch((err) => {
          throw err;
        });
        if (cancelled || !summary) {
          if (!cancelled) setError('Match not found.');
          return;
        }
        if (cancelled) return;
        setMatch(summary);

        const xi = await db.getPlayingXI(matchId);
        if (cancelled) return;
        const map: Record<string, PlayerRow> = {};
        const teams: Record<string, string> = {};
        for (const entry of xi) {
          map[entry.player.id] = entry.player;
          teams[entry.player.id] = entry.team_id;
        }
        setPlayers(map);
        setPlayerTeams(teams);

        const [rows, remote] = await Promise.all([
          db.listInnings(matchId),
          db.listDeliveries(matchId).catch((): [] => []),
        ]);
        if (cancelled) return;

        const known = new Set(eventsRef.current.map((e) => e.id));
        const incoming = remote.map(recordFromRow).filter((r) => !known.has(r.id));
        if (incoming.length > 0) {
          const merged = [...eventsRef.current, ...incoming];
          merged.sort((a, b) =>
            a.inningsNo !== b.inningsNo
              ? a.inningsNo - b.inningsNo
              : a.sequenceNo - b.sequenceNo,
          );
          eventsRef.current = merged;
          void persistCache();
        }
        rowsRef.current = rows;
        setInningsRows(rows);
        hydratedRef.current = true;
        setInnings(rebuild(rows, eventsRef.current, Number(summary.overs_limit)));
      } catch (err) {
        if (!cancelled) setError(db.describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [matchId, rebuild, persistCache]);

  // ------------------------------------------------------------ realtime --
  useEffect(
    () =>
      subscribeToMatch(matchId, {
        onDeliveryInsert: (row) => {
          if (!hydratedRef.current) return;
          const record = recordFromRow(row);
          if (eventsRef.current.some((e) => e.id === record.id)) return;
          eventsRef.current = [...eventsRef.current, record];
          void persistCache();
          setInnings(rebuild(rowsRef.current, eventsRef.current, oversLimit));
        },
        onMatchUpdate: (row) => {
          setMatch((prev) =>
            prev
              ? {
                  ...prev,
                  ...row,
                  team_a: prev.team_a,
                  team_b: prev.team_b,
                }
              : prev,
          );
        },
        onInningsUpsert: (row) => {
          const idx = rowsRef.current.findIndex((r) => r.id === row.id);
          const next =
            idx >= 0
              ? rowsRef.current.map((r, i) => (i === idx ? row : r))
              : [...rowsRef.current, row].sort((a, b) => a.number - b.number);
          rowsRef.current = next;
          setInningsRows(next);
        },
        onStatusChange: setConnection,
      }),
    [matchId, oversLimit, rebuild, persistCache],
  );

  // ------------------------------------------------------------- actions --

  const current = innings.find((i) => i.status === 'in_progress') ?? null;

  const snapshotFor = useCallback(
    (state: InningsState): InningsRow | null => {
      const row = rowsRef.current[state.number - 1];
      if (!row) return null;
      return {
        ...row,
        status: state.status === 'completed' ? 'completed' : 'in_progress',
        runs: state.runs,
        wickets: state.wickets,
        legal_balls: state.legalBalls,
        completed_at: state.status === 'completed' ? new Date().toISOString() : null,
      };
    },
    [],
  );

  /** Start the next innings (1 or 2) based on toss metadata. */
  const startInnings = useCallback(() => {
    if (!match) return;
    const number = rowsRef.current.length + 1;
    if (number > 2) return;

    const firstBatting = battingFirstOf(match);
    const battingTeamId =
      number === 1 ? firstBatting : otherTeam(match, firstBatting);
    const bowlingTeamId = otherTeam(match, battingTeamId);
    const previousFirstRuns = innings.find((i) => i.number === 1)?.runs ?? 0;
    const target = number === 2 ? previousFirstRuns + 1 : undefined;

    const row: InningsRow = {
      id: newId(),
      match_id: match.id,
      number,
      batting_team_id: battingTeamId,
      bowling_team_id: bowlingTeamId,
      status: 'in_progress',
      target: target ?? null,
      runs: 0,
      wickets: 0,
      legal_balls: 0,
      completed_at: null,
    };

    const nextRows = [...rowsRef.current, row];
    rowsRef.current = nextRows;
    setInningsRows(nextRows);

    if (number === 1) {
      enqueueOp({
        kind: 'match',
        id: match.id,
        patch: { status: 'live', started_at: new Date().toISOString() },
      });
    }
    enqueueOp({ kind: 'innings', row });

    const state = createInnings({
      number,
      battingTeamId,
      bowlingTeamId,
      target,
    });
    setInnings(number === 1 ? [state] : [innings[0], state]);
  }, [match, innings]);

  const finishMatchPatch = useCallback(
    (finalStates: InningsState[]): Partial<MatchRow> | null => {
      if (!match) return null;
      const second = finalStates[1];
      if (!second || second.status !== 'completed') return null;
      const result: MatchResult | null = computeMatchResult({
        config: {
          matchId: match.id,
          oversLimit,
          teamAId: match.team_a_id,
          teamBId: match.team_b_id,
        },
        innings: finalStates,
      });
      const patch: Partial<MatchRow> = {
        status: result ? 'completed' : 'no_result',
        completed_at: new Date().toISOString(),
      };
      if (result) {
        patch.result_type = result.resultType;
        patch.result_margin = result.margin ?? null;
        patch.result_text = `${teamNameOf(result.winnerTeamId, match)} ${result.text}`;
        patch.winner_team_id = result.winnerTeamId ?? null;
      }
      return patch;
    },
    [match, oversLimit],
  );

  const record = useCallback(
    (input: DeliveryInput) => {
      if (!scorer || !current || !match) return;
      try {
        const applied = applyDelivery(current, { ...input, id: newId() });
        const nextInnings = isInningsOversComplete(applied.innings, oversLimit)
          ? completeInnings(applied.innings)
          : applied.innings;

        eventsRef.current = [...eventsRef.current, applied.record];
        setInnings((prev) =>
          prev.map((i) => (i.number === nextInnings.number ? nextInnings : i)),
        );
        void persistCache();

        const inningsRow = rowsRef.current[nextInnings.number - 1];
        if (inningsRow) {
          enqueueOp({ kind: 'delivery', row: rowFromRecord(applied.record, match.id, inningsRow.id) });
          const snapshot = snapshotFor(nextInnings);
          if (snapshot) enqueueOp({ kind: 'innings', row: snapshot });
        }

        void Haptics.notificationAsync(
          input.wicket && input.wicket.type !== 'retired_hurt'
            ? Haptics.NotificationFeedbackType.Error
            : Haptics.NotificationFeedbackType.Success,
        ).catch(() => undefined);

        const patch =
          nextInnings.status === 'completed'
            ? finishMatchPatch(
                innings.map((i) => (i.number === nextInnings.number ? nextInnings : i)),
              )
            : null;
        if (patch) enqueueOp({ kind: 'match', id: match.id, patch });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not record that ball.');
      }
    },
    [scorer, current, match, oversLimit, innings, persistCache, snapshotFor, finishMatchPatch],
  );

  const undo = useCallback(() => {
    if (!scorer || !match || eventsRef.current.length === 0) return;
    const removed = eventsRef.current[eventsRef.current.length - 1];
    eventsRef.current = eventsRef.current.slice(0, -1);
    void persistCache();

    const rebuiltAll: InningsState[] = [];
    for (let n = 1; n <= rowsRef.current.length; n++) {
      const rebuilt = rebuild(rowsRef.current.slice(0, n), eventsRef.current, oversLimit)[n - 1];
      if (rebuilt) rebuiltAll.push(rebuilt);
    }
    setInnings(rebuiltAll);

    enqueueOp({ kind: 'delivery_delete', id: removed.id });
    for (let n = 1; n <= rowsRef.current.length; n++) {
      const snapshot = snapshotFor(rebuiltAll[n - 1]);
      if (snapshot) enqueueOp({ kind: 'innings', row: snapshot });
    }
  }, [scorer, match, oversLimit, rebuild, persistCache, snapshotFor]);

  const chooseNewBatter = useCallback(
    (playerId: string) => {
      if (!scorer || !current) return;
      setInnings((prev) =>
        prev.map((i) => (i.number === current.number ? setNewBatter(i, playerId) : i)),
      );
    },
    [current, scorer],
  );

  const chooseBowler = useCallback(
    (playerId: string) => {
      if (!scorer || !current) return;
      setInnings((prev) =>
        prev.map((i) => (i.number === current.number ? setBowler(i, playerId) : i)),
      );
    },
    [current, scorer],
  );

  const swapStrike = useCallback(() => {
    if (!scorer || !current?.strikerId || !current.nonStrikerId) return;
    setInnings((prev) =>
      prev.map((i) => (i.number === current.number ? swapStrikeEngine(i) : i)),
    );
  }, [current, scorer]);

  const setPlayerOfMatch = useCallback(
    async (playerId: string) => {
      if (!match) return;
      enqueueOp({ kind: 'match', id: match.id, patch: { player_of_match_id: playerId } });
      setMatch((prev) => (prev ? { ...prev, player_of_match_id: playerId } : prev));
    },
    [match],
  );

  const setMatchLifecycle = useCallback(
    async (status: MatchRow['status'], resultText: string) => {
      if (!match) return;
      const patch: Partial<MatchRow> = {
        status,
        result_type: 'no_result',
        result_text: resultText,
        completed_at: new Date().toISOString(),
      };
      await db.updateMatch(match.id, patch);
      setMatch((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [match],
  );

  const stopMatch = useCallback(
    (reason: string) => setMatchLifecycle('no_result', `Match abandoned: ${reason.trim()}`),
    [setMatchLifecycle],
  );
  const cancelMatch = useCallback(
    () => setMatchLifecycle('no_result', 'Match cancelled'),
    [setMatchLifecycle],
  );
  const archiveMatch = useCallback(
    () => setMatchLifecycle('no_result', 'Archived'),
    [setMatchLifecycle],
  );
  const deleteMatch = useCallback(async () => {
    if (match) await db.deleteMatch(match.id);
  }, [match]);

  return {
    loading,
    error,
    match,
    innings,
    current,
    players,
    playerTeams,
    oversLimit,
    connection,
    inningsRows,
    canUndo: canUndo && scorer,
    startInnings,
    record,
    undo,
    chooseNewBatter,
    chooseBowler,
    swapStrike,
    setPlayerOfMatch,
    stopMatch,
    cancelMatch,
    archiveMatch,
    deleteMatch,
  };
}

