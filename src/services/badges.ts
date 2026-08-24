/**
 * Badge evaluation. Runs after a match is completed by the scoring device.
 * Per-match achievements are computed from engine states; career-gated ones
 * use small targeted aggregate queries only for candidates that actually did
 * something notable this match, keeping evaluation cheap.
 */
import { strikeRate } from '../engine/scoring';
import type { InningsState } from '../types/cricket';
import * as db from './database';
import { supabase } from '../../lib/supabase';

export interface BadgeAward {
  playerId: string;
  badgeId: string;
}

const QUERY_LIMIT = 500;

interface MatchPlayerStats {
  runsByBatter: Map<
    string,
    { runs: number; balls: number; fours: number; sixes: number }
  >;
  bowlingByBowler: Map<string, { wickets: number; maidens: number }>;
  catchesByFielder: Map<string, number>;
  runOutsByFielder: Map<string, number>;
}

function collectMatchStats(states: InningsState[]): MatchPlayerStats {
  const stats: MatchPlayerStats = {
    runsByBatter: new Map(),
    bowlingByBowler: new Map(),
    catchesByFielder: new Map(),
    runOutsByFielder: new Map(),
  };
  for (const state of states) {
    for (const b of Object.values(state.batters)) {
      const prev =
        stats.runsByBatter.get(b.id) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 };
      stats.runsByBatter.set(b.id, {
        runs: prev.runs + b.runs,
        balls: prev.balls + b.balls,
        fours: prev.fours + b.fours,
        sixes: prev.sixes + b.sixes,
      });
    }
    for (const bw of Object.values(state.bowlers)) {
      const prev = stats.bowlingByBowler.get(bw.id) ?? { wickets: 0, maidens: 0 };
      stats.bowlingByBowler.set(bw.id, {
        wickets: prev.wickets + bw.wickets,
        maidens: prev.maidens + bw.maidens,
      });
    }
    for (const delivery of state.timeline) {
      if (!delivery.wicket) continue;
      if (delivery.wicket.type === 'caught' && delivery.wicket.fielderId) {
        const f = delivery.wicket.fielderId;
        stats.catchesByFielder.set(f, (stats.catchesByFielder.get(f) ?? 0) + 1);
      }
      if (delivery.wicket.type === 'run_out' && delivery.wicket.fielderId) {
        const f = delivery.wicket.fielderId;
        stats.runOutsByFielder.set(f, (stats.runOutsByFielder.get(f) ?? 0) + 1);
      }
    }
  }
  return stats;
}

const BOWLER_CREDITED = ['bowled', 'caught', 'lbw', 'stumped', 'hit_wicket'];

/** Bowlers with 3 consecutive credited wickets within one innings. */
function detectHatTricks(states: InningsState[]): Set<string> {
  const found = new Set<string>();
  for (const state of states) {
    let streakBowler = '';
    let streak = 0;
    for (const d of state.timeline) {
      if (d.wicket && BOWLER_CREDITED.includes(d.wicket.type)) {
        streak = d.bowlerId === streakBowler ? streak + 1 : 1;
        streakBowler = d.bowlerId;
        if (streak >= 3) found.add(d.bowlerId);
      } else if (d.extraType !== 'wide') {
        streak = 0;
        streakBowler = '';
      }
    }
  }
  return found;
}

async function countDeliveries(
  column: string,
  playerId: string,
  extra: Record<string, string | number | boolean>,
): Promise<number> {
  let query = supabase.from('deliveries').select('id', { count: 'exact', head: true }).eq(column, playerId);
  for (const [key, value] of Object.entries(extra)) query = query.eq(key, value);
  const { count, error } = await query;
  return error ? 0 : (count ?? 0);
}

/**
 * Per-innings batting totals for a player, newest first (bounded).
 * Used by the Consistency King check.
 */
async function recentInningsRuns(playerId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from('deliveries')
    .select('innings_id, runs_off_bat')
    .eq('striker_id', playerId)
    .order('created_at', { ascending: false })
    .limit(QUERY_LIMIT);
  if (error || !data) return [];
  const totals = new Map<string, number>();
  for (const row of data as { innings_id: string; runs_off_bat: number }[]) {
    totals.set(row.innings_id, (totals.get(row.innings_id) ?? 0) + row.runs_off_bat);
  }
  return [...totals.values()];
}

async function hasBadge(playerId: string, badgeId: string): Promise<boolean> {
  const { count } = await supabase
    .from('player_badges')
    .select('player_id', { count: 'exact', head: true })
    .eq('player_id', playerId)
    .eq('badge_id', badgeId);
  return (count ?? 0) > 0;
}

export interface BadgeEvaluationResult {
  awards: BadgeAward[];
}

/** Evaluate + persist badge awards for a completed match; returns new ones. */
export async function evaluateBadgesForMatch(
  matchId: string,
  states: InningsState[],
  playerOfMatchId?: string | null,
): Promise<BadgeEvaluationResult> {
  const stats = collectMatchStats(states);
  const candidate: BadgeAward[] = [];
  const seen = new Set<string>();
  const push = async (playerId: string, badgeId: string) => {
    const key = `${playerId}:${badgeId}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (!(await hasBadge(playerId, badgeId))) {
      candidate.push({ playerId, badgeId });
    }
  };

  // ---- Batting ----
  const bigHitters: string[] = [];
  const thirtyPlus: string[] = [];
  for (const [id, b] of stats.runsByBatter) {
    await push(id, 'first_run');
    if (b.runs >= 50 && b.runs < 100) await push(id, 'half_century');
    if (b.runs >= 100) await push(id, 'century');
    if (b.sixes >= 5) {
      bigHitters.push(id);
      await push(id, 'five_sixes');
    }
    if (b.runs >= 30) thirtyPlus.push(id);
    if (b.balls >= 10 && strikeRate(b.runs, b.balls) >= 150) await push(id, 'sr_150');
  }

  // ---- Bowling ----
  const hatTricks = detectHatTricks(states);
  for (const [id, b] of stats.bowlingByBowler) {
    await push(id, 'first_wicket');
    if (b.wickets >= 3 && b.wickets < 5) await push(id, 'three_wicket_haul');
    if (b.wickets >= 5) await push(id, 'five_wicket_haul');
    if (hatTricks.has(id)) await push(id, 'hat_trick');
    if (b.maidens >= 1) await push(id, 'maiden_over');
  }

  // ---- Fielding ----
  const catchers: string[] = [];
  for (const [id, n] of stats.catchesByFielder) {
    if (n >= 3) {
      catchers.push(id);
      await push(id, 'three_catches');
    }
  }
  for (const id of stats.runOutsByFielder.keys()) {
    const career = await countDeliveries('fielder_id', id, { wicket_type: 'run_out' });
    if (career >= 3) await push(id, 'run_out_specialist');
  }

  // ---- Special ----
  if (playerOfMatchId) await push(playerOfMatchId, 'player_of_match');

  let topRunsId = '';
  let topRuns = -1;
  let tieRuns = false;
  for (const [id, b] of stats.runsByBatter) {
    if (b.runs > topRuns) {
      topRuns = b.runs;
      topRunsId = id;
      tieRuns = false;
    } else if (b.runs === topRuns) tieRuns = true;
  }
  if (topRuns > 0 && !tieRuns) await push(topRunsId, 'top_run_scorer');

  let topWktsId = '';
  let topWkts = -1;
  let tieWkts = false;
  for (const [id, b] of stats.bowlingByBowler) {
    if (b.wickets > topWkts) {
      topWkts = b.wickets;
      topWktsId = id;
      tieWkts = false;
    } else if (b.wickets === topWkts) tieWkts = true;
  }
  if (topWkts > 0 && !tieWkts) await push(topWktsId, 'top_wicket_taker');

  // Fearless Performer — 50+ runs AND 3+ wickets in the same match.
  for (const [id, b] of stats.runsByBatter) {
    const bowl = stats.bowlingByBowler.get(id);
    if (b.runs >= 50 && bowl && bowl.wickets >= 3) await push(id, 'fearless_performer');
  }

  // Career-gated checks, only for rare candidates:
  for (const id of bigHitters) {
    const sixes = await countDeliveries('striker_id', id, { runs_off_bat: 6 });
    if (sixes >= 10) await push(id, 'ten_sixes_career');
  }
  for (const id of catchers) {
    const catches = await countDeliveries('fielder_id', id, { wicket_type: 'caught' });
    if (catches >= 5) await push(id, 'five_catches_career');
  }
  for (const id of thirtyPlus.slice(0, 5)) {
    const recent = await recentInningsRuns(id);
    if (recent.length >= 3 && recent.slice(0, 3).every((runs) => runs >= 30)) {
      await push(id, 'consistency_king');
    }
  }

  // Persist everything that was genuinely new.
  for (const award of candidate) {
    await db.awardBadge({
      player_id: award.playerId,
      badge_id: award.badgeId,
      match_id: matchId,
      earned_at: new Date().toISOString(),
    });
  }
  return { awards: candidate };
}
