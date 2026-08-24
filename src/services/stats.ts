/**
 * Career statistics & rankings computed from actual delivery data.
 * All functions here are pure; the single fetch entry point loads a bounded
 * window of completed matches so lists stay paginated and fast.
 */
import { economy, strikeRate } from '../engine/scoring';
import type { DeliveryRecord, InningsState } from '../types/cricket';
import { replayInnings, createInnings } from '../engine/scoring';
import type { InningsRow, MatchRow } from '../types/db';

export interface CareerStats {
  playerId: string;
  matches: number;
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  highest: number;
  fifties: number;
  hundreds: number;
  outs: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  maidens: number;
  bestWickets: number;
  bestRunsForWickets: number;
  catches: number;
  runOuts: number;
}

/** Transparent ranking model — points shown in the Rankings screen legend. */
export const RANKING_WEIGHTS = {
  run: 1,
  four: 1,
  six: 2,
  wicket: 20,
  maiden: 8,
  dotBall: 0.5,
  catch: 10,
  runOut: 10,
  strikeRateBonusThreshold: 120,
  strikeRateBonus: 25,
  economyBonusMax: 6,
  economyBonus: 30,
  minBallsForBonuses: 12,
} as const;

export function battingPoints(s: CareerStats): number {
  const sr = strikeRate(s.runs, s.balls);
  return Math.round(
    s.runs * RANKING_WEIGHTS.run +
      s.fours * RANKING_WEIGHTS.four +
      s.sixes * RANKING_WEIGHTS.six +
      (s.balls >= RANKING_WEIGHTS.minBallsForBonuses &&
      sr >= RANKING_WEIGHTS.strikeRateBonusThreshold
        ? RANKING_WEIGHTS.strikeRateBonus
        : 0),
  );
}

export function bowlingPoints(s: CareerStats): number {
  const econ = economy(s.runsConceded, s.ballsBowled);
  return Math.round(
    s.wickets * RANKING_WEIGHTS.wicket +
      s.maidens * RANKING_WEIGHTS.maiden +
      countDots(s) * RANKING_WEIGHTS.dotBall +
      (s.ballsBowled >= RANKING_WEIGHTS.minBallsForBonuses && econ <= RANKING_WEIGHTS.economyBonusMax
        ? RANKING_WEIGHTS.economyBonus
        : 0),
  );
}

function countDots(_s: CareerStats): number {
  // Dots are not persisted per bowler in career view; approximated as zero.
  // The transparent model still rewards wickets, maidens and economy.
  return 0;
}

export function fieldingPoints(s: CareerStats): number {
  return (
    s.catches * RANKING_WEIGHTS.catch + s.runOuts * RANKING_WEIGHTS.runOut
  );
}

export function overallPoints(s: CareerStats): number {
  return battingPoints(s) + bowlingPoints(s) + fieldingPoints(s);
}

// --------------------------------------------------------------- aggregation --

export interface PlayerMatchBatting {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  matchId: string;
  date: string;
}

/** Rebuild engine states for every innings of a match from its deliveries. */
export function buildInningsStates(
  rows: InningsRow[],
  events: DeliveryRecord[],
  oversLimit: number,
): InningsState[] {
  return rows.map((row) => {
    let base = createInnings({
      number: row.number,
      battingTeamId: row.batting_team_id,
      bowlingTeamId: row.bowling_team_id,
      target: row.target ?? undefined,
    });
    base.status = 'in_progress';
    base = replayInnings(
      base,
      events.filter((e) => e.inningsNo === row.number),
    );
    if (row.status === 'completed') base.status = 'completed';
    else if (base.legalBalls >= oversLimit * 6) base.status = 'completed';
    return base;
  });
}

export class CareerAggregator {
  private map = new Map<string, CareerStats>();
  private matchPlayers = new Map<string, Set<string>>();
  /** Per-player chronological batting entries for form/trends. */
  battingTimeline: PlayerMatchBatting[] = [];

  get(playerId: string): CareerStats {
    let s = this.map.get(playerId);
    if (!s) {
      s = emptyStats(playerId);
      this.map.set(playerId, s);
    }
    return s;
  }

  addMatchParticipation(matchId: string, playerIds: Iterable<string>): void {
    for (const id of playerIds) {
      let set = this.matchPlayers.get(id);
      if (!set) {
        set = new Set();
        this.matchPlayers.set(id, set);
      }
      set.add(matchId);
    }
  }

  addBatting(
    playerId: string,
    b: { runs: number; balls: number; fours: number; sixes: number },
    isOut: boolean,
    matchId: string,
    date: string,
  ): void {
    const s = this.get(playerId);
    s.innings += 1;
    s.runs += b.runs;
    s.balls += b.balls;
    s.fours += b.fours;
    s.sixes += b.sixes;
    s.highest = Math.max(s.highest, b.runs);
    if (b.runs >= 100) s.hundreds += 1;
    else if (b.runs >= 50) s.fifties += 1;
    if (isOut) s.outs += 1;
    if (b.runs > 0 || b.balls > 0) {
      this.battingTimeline.push({ playerId, ...b, out: isOut, matchId, date });
    }
  }

  addBowling(
    playerId: string,
    b: { legalBalls: number; runsConceded: number; wickets: number; maidens: number },
  ): void {
    const s = this.get(playerId);
    s.ballsBowled += b.legalBalls;
    s.runsConceded += b.runsConceded;
    s.wickets += b.wickets;
    s.maidens += b.maidens;
    if (
      b.wickets > s.bestWickets ||
      (b.wickets === s.bestWickets && b.runsConceded < s.bestRunsForWickets)
    ) {
      s.bestWickets = b.wickets;
      s.bestRunsForWickets = b.runsConceded;
    }
  }

  addFielding(playerId: string, kind: 'catch' | 'run_out'): void {
    const s = this.get(playerId);
    if (kind === 'catch') s.catches += 1;
    else s.runOuts += 1;
  }

  finalize(): CareerStats[] {
    const out: CareerStats[] = [];
    for (const [playerId, s] of this.map) {
      s.matches = this.matchPlayers.get(playerId)?.size ?? 0;
      out.push(s);
    }
    return out;
  }
}

export function emptyStats(playerId: string): CareerStats {
  return {
    playerId,
    matches: 0,
    innings: 0,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    highest: 0,
    fifties: 0,
    hundreds: 0,
    outs: 0,
    wickets: 0,
    ballsBowled: 0,
    runsConceded: 0,
    maidens: 0,
    bestWickets: 0,
    bestRunsForWickets: 0,
    catches: 0,
    runOuts: 0,
  };
}

/** Aggregate careers from rebuilt innings states across many matches. */
export function aggregateCareers(
  perMatchStates: { match: MatchRow; states: InningsState[] }[],
): CareerStats[] {
  const agg = new CareerAggregator();
  for (const { match, states } of perMatchStates) {
    const participants = new Set<string>();
    for (const state of states) {
      for (const batterId of Object.keys(state.batters)) participants.add(batterId);
      for (const bowlerId of Object.keys(state.bowlers)) participants.add(bowlerId);

      for (const batter of Object.values(state.batters)) {
        agg.addBatting(
          batter.id,
          batter,
          batter.isOut,
          match.id,
          match.completed_at ?? match.created_at,
        );
      }
      for (const bowler of Object.values(state.bowlers)) {
        agg.addBowling(bowler.id, {
          legalBalls: bowler.legalBalls,
          runsConceded: bowler.runsConceded,
          wickets: bowler.wickets,
          maidens: bowler.maidens,
        });
      }
      for (const delivery of state.timeline) {
        if (delivery.wicket?.type === 'caught' && delivery.wicket.fielderId) {
          agg.addFielding(delivery.wicket.fielderId, 'catch');
        }
        if (delivery.wicket?.type === 'run_out' && delivery.wicket.fielderId) {
          agg.addFielding(delivery.wicket.fielderId, 'run_out');
        }
      }
    }
    agg.addMatchParticipation(match.id, participants);
  }
  return agg.finalize();
}
