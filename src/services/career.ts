/**
 * Aggregation helpers turning a career window (recent completed matches)
 * into engine states, career statistics, leaders and ranking tables.
 */
import { battingPoints, bowlingPoints, fieldingPoints, overallPoints } from './stats';
import {
  buildInningsStates,
  aggregateCareers,
  type CareerStats,
} from './stats';
import { toDeliveryRecords } from './delivery-mapping';
import type { InningsState } from '../types/cricket';
import type { CareerWindowEntry } from './database';

export interface ProcessedMatch {
  match: CareerWindowEntry['match'];
  states: InningsState[];
}

/** Rebuild engine states for every innings in the window. */
export function processWindow(window: CareerWindowEntry[]): {
  perMatch: ProcessedMatch[];
  careers: Map<string, CareerStats>;
} {
  const perMatch = window.map((entry) => ({
    match: entry.match,
    states: buildInningsStates(
      entry.innings,
      toDeliveryRecords(entry.deliveries),
      Number(entry.match.overs_limit),
    ),
  }));
  const list = aggregateCareers(perMatch);
  const careers = new Map(list.map((s) => [s.playerId, s]));
  return { perMatch, careers };
}

export interface LeaderRow {
  playerId: string;
  value: number;
}

export function topBy(
  careers: Map<string, CareerStats>,
  key: 'runs' | 'wickets',
  limit = 5,
): LeaderRow[] {
  return [...careers.values()]
    .filter((s) => (key === 'runs' ? s.runs > 0 : s.wickets > 0))
    .sort((a, b) => b[key] - a[key])
    .slice(0, limit)
    .map((s) => ({ playerId: s.playerId, value: s[key] }));
}

export interface RankEntry {
  playerId: string;
  points: number;
  rank: number;
  movement: number; // positive = climbed since previous match
}

export const RANK_TABLES = ['overall', 'batting', 'bowling', 'all_rounder'] as const;
export type RankTable = (typeof RANK_TABLES)[number];

function scoreFor(table: RankTable, s: CareerStats): number {
  switch (table) {
    case 'batting':
      return battingPoints(s);
    case 'bowling':
      return bowlingPoints(s);
    case 'all_rounder':
      // Balanced contribution required to appear as an all-rounder.
      return Math.min(battingPoints(s), bowlingPoints(s)) * 2 + fieldingPoints(s);
    case 'overall':
      return overallPoints(s);
  }
}

function eligibleFor(table: RankTable, s: CareerStats): boolean {
  if (table === 'batting') return s.innings > 0;
  if (table === 'bowling') return s.ballsBowled > 0;
  if (table === 'all_rounder') return s.innings > 0 && s.ballsBowled >= 12;
  return s.matches > 0;
}

export function computeRankings(
  careers: Map<string, CareerStats>,
  table: RankTable,
): RankEntry[] {
  const scored = [...careers.values()]
    .filter((s) => eligibleFor(table, s))
    .map((s) => ({ playerId: s.playerId, points: scoreFor(table, s) }))
    .sort((a, b) => b.points - a.points);
  return scored.map((row, i) => ({ ...row, rank: i + 1, movement: 0 }));
}

/**
 * Ranking history: recompute ranks excluding the most recent match to derive
 * each player's movement. Cheap and fully transparent.
 */
export function computeRankingsWithMovement(
  window: CareerWindowEntry[],
  table: RankTable,
): RankEntry[] {
  const current = processWindow(window).careers;
  const ranked = computeRankings(current, table);

  if (window.length > 1) {
    const previous = processWindow(window.slice(1)).careers;
    const prevRanks = new Map(computeRankings(previous, table).map((r) => [r.playerId, r.rank]));
    for (const entry of ranked) {
      const prev = prevRanks.get(entry.playerId);
      entry.movement = prev === undefined ? 0 : prev - entry.rank;
    }
  }
  return ranked;
}

export interface PlayerTrend {
  label: string;
  runs: number;
  balls: number;
  strikeRate: number;
  wickets: number;
  economy: number;
}

/** Chronological per-match performance for one player (oldest first). */
export function playerTrends(
  perMatch: ProcessedMatch[],
  playerId: string,
): PlayerTrend[] {
  const trends: PlayerTrend[] = [];
  for (const { match, states } of [...perMatch].reverse()) {
    let runs = 0;
    let balls = 0;
    let wickets = 0;
    let conceded = 0;
    let bowledBalls = 0;
    for (const state of states) {
      const bat = state.batters[playerId];
      if (bat) {
        runs += bat.runs;
        balls += bat.balls;
      }
      const bowl = state.bowlers[playerId];
      if (bowl) {
        wickets += bowl.wickets;
        conceded += bowl.runsConceded;
        bowledBalls += bowl.legalBalls;
      }
    }
    if (balls === 0 && bowledBalls === 0) continue;
    trends.push({
      label: (match.completed_at ?? match.created_at ?? '').slice(5, 10),
      runs,
      balls,
      strikeRate: balls > 0 ? Math.round((runs / balls) * 100) : 0,
      wickets,
      economy:
        bowledBalls > 0 ? Math.round((conceded / bowledBalls) * 600) / 100 : 0,
    });
  }
  return trends;
}
