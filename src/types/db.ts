/** Row types mirroring supabase/migrations/0001_initial_schema.sql. */

import type { ExtraType, MatchStatus, ResultType, TossDecision, WicketType } from './cricket';

export interface TeamRow {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  created_at: string;
}

export type PlayerRole = 'batter' | 'bowler' | 'all_rounder' | 'keeper';

export interface PlayerRow {
  id: string;
  name: string;
  photo_url: string | null;
  role: PlayerRole;
  batting_style: 'right' | 'left';
  bowling_style: 'pace' | 'spin' | 'none';
  created_at: string;
}

export interface TeamPlayerRow {
  team_id: string;
  player_id: string;
  jersey_number: number | null;
}

export interface TournamentRow {
  id: string;
  name: string;
  season: string | null;
  points_win: number;
  points_tie: number;
  points_loss: number;
  created_at: string;
}

export interface TournamentTeamRow {
  tournament_id: string;
  team_id: string;
}

export interface MatchRow {
  id: string;
  tournament_id: string | null;
  team_a_id: string;
  team_b_id: string;
  overs_limit: number;
  venue: string | null;
  toss_winner_id: string | null;
  toss_decision: TossDecision | null;
  status: MatchStatus;
  winner_team_id: string | null;
  result_type: ResultType | null;
  result_margin: number | null;
  result_text: string | null;
  player_of_match_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MatchPlayerRow {
  match_id: string;
  player_id: string;
  team_id: string;
}

export interface InningsRow {
  id: string;
  match_id: string;
  number: number;
  batting_team_id: string;
  bowling_team_id: string;
  status: 'in_progress' | 'completed';
  target: number | null;
  runs: number;
  wickets: number;
  legal_balls: number;
  completed_at: string | null;
}

export type ExtraTypeRow = ExtraType;

export interface DeliveryRow {
  id: string;
  match_id: string;
  innings_id: string;
  innings_no: number;
  sequence_no: number;
  over_number: number;
  ball_in_over: number;
  striker_id: string;
  non_striker_id: string;
  bowler_id: string;
  runs_off_bat: number;
  extra_type: ExtraTypeRow | null;
  extra_runs: number;
  total_runs: number;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type: WicketType | null;
  dismissed_player_id: string | null;
  fielder_id: string | null;
  run_out_runs: number | null;
  created_at: string;
}

export interface BadgeRow {
  id: string;
  name: string;
  description: string;
  category: 'batting' | 'bowling' | 'fielding' | 'special';
}

export interface PlayerBadgeRow {
  player_id: string;
  badge_id: string;
  match_id: string | null;
  earned_at: string;
}
