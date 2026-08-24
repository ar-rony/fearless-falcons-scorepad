/** Core cricket domain types shared by the engine, services and UI. */

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty';

export const EXTRA_LABELS: Record<ExtraType, string> = {
  wide: 'WD',
  no_ball: 'NB',
  bye: 'B',
  leg_bye: 'LB',
  penalty: 'PEN',
};

export type WicketType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'retired_hurt'
  | 'retired_out'
  | 'other';

export const WICKET_LABELS: Record<WicketType, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  lbw: 'LBW',
  run_out: 'Run Out',
  stumped: 'Stumped',
  hit_wicket: 'Hit Wicket',
  retired_hurt: 'Retired Hurt',
  retired_out: 'Retired Out',
  other: 'Other',
};

/** Dismissals credited to the bowler. */
const BOWLER_CREDITED = new Set<WicketType>([
  'bowled', 'caught', 'lbw', 'stumped', 'hit_wicket',
]);
export function isBowlerCreditedWicket(t: WicketType): boolean {
  return BOWLER_CREDITED.has(t);
}

/** Retired batters may return later; they are not out. */
export function isRetirement(t: WicketType): boolean {
  return t === 'retired_hurt' || t === 'retired_out';
}

export type MatchFormat = { label: string; overs: number };

export const MATCH_FORMATS: readonly MatchFormat[] = [
  { label: 'T10', overs: 10 },
  { label: 'T20', overs: 20 },
  { label: 'ODI', overs: 50 },
] as const;

export const MAX_WICKETS = 10;
export const BALLS_PER_OVER = 6;

export type TossDecision = 'bat' | 'bowl';
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'no_result';
export type ResultType = 'runs' | 'wickets' | 'tie' | 'no_result';

/** A single delivery as recorded by the scorer (engine input). */
export interface DeliveryInput {
  runsOffBat: number;
  extraType?: ExtraType;
  /** Total extra runs awarded for this delivery (e.g. wide 1 + byes). */
  extraRuns?: number;
  wicket?: WicketInfo;
}

export interface WicketInfo {
  type: WicketType;
  dismissedPlayerId: string;
  fielderId?: string;
  /** Runs completed before a run out; added to team total, not the batter. */
  runOutRuns?: number;
}

/** A delivery persisted with its position in the match (engine input + record). */
export interface DeliveryRecord extends DeliveryInput {
  id: string;
  inningsNo: number;
  sequenceNo: number;
  overNumber: number;
  ballInOver: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  /** Always materialised on records (0 when none). */
  extraRuns: number;
  /** batterRuns + extraRuns (+ run-out runs); what the team score gains. */
  totalRuns: number;
}

export interface BatterStats {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  isRetired: boolean;
  dismissal?: Dismissal;
  order: number;
}

export interface Dismissal {
  type: WicketType;
  fielderId?: string;
  bowlerId?: string;
}

export interface BowlerStats {
  id: string;
  legalBalls: number;
  runsConceded: number;
  maidens: number;
  wickets: number;
  dots: number;
  wides: number;
  noBalls: number;
  /** Runs conceded in the over currently being bowled. */
  currentOverRuns: number;
  currentOverLegalBalls: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runsAtFall: number;
  overDisplay: string;
  batterId: string;
  partnershipRuns: number;
}

export interface Partnership {
  batter1Id: string;
  batter2Id: string;
  runs: number;
  balls: number;
}

export type InningsStatus = 'not_started' | 'in_progress' | 'completed';

export interface InningsState {
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  status: InningsStatus;
  target?: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: { wides: number; noBalls: number; byes: number; legByes: number; penalties: number };
  batterOrder: string[];
  batters: Record<string, BatterStats>;
  bowlers: Record<string, BowlerStats>;
  strikerId?: string;
  nonStrikerId?: string;
  bowlerId?: string;
  previousBowlerId?: string;
  fow: FallOfWicket[];
  partnership: Partnership;
  timeline: DeliveryRecord[];
  awaitingNewBatter: boolean;
  awaitingNewBowler: boolean;
  awaitingNewOver: boolean;
}

export interface MatchConfig {
  matchId: string;
  oversLimit: number;
  teamAId: string;
  teamBId: string;
}

export interface MatchState {
  config: MatchConfig;
  innings: InningsState[];
}

export interface MatchResult {
  resultType: ResultType;
  winnerTeamId?: string;
  margin?: number;
  text: string;
  playerOfMatchId?: string;
}
