/**
 * Typed data-access layer over the existing Supabase client.
 * All network reads/writes go through here — screens never call supabase
 * directly, so query shapes stay in one place and errors normalize once.
 */
import { supabase } from '../../lib/supabase';

import type { TossDecision } from '../types/cricket';
import type {
    BadgeRow,
    DeliveryRow,
    InningsRow,
    MatchPlayerRow,
    MatchRow,
    PlayerBadgeRow,
    PlayerRow,
    TeamPlayerRow,
    TeamRow,
    TournamentRow,
} from '../types/db';

/** Friendly message for any failure; raw DB errors never reach users. */
export function describeError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const typedError = error as { message: unknown; code?: unknown };
    const message = String(typedError.message);
    if (typedError.code === 'PGRST205' || /Could not find the table/i.test(message)) {
      return 'Database setup is incomplete. Run the migration in supabase/migrations/0001_initial_schema.sql, then reload the app.';
    }
    if (/fetch|network|Failed to fetch/i.test(message)) {
      return 'You appear to be offline. Changes are saved on this device.';
    }
    if (/JWT|api key/i.test(message)) {
      return 'Connection problem. Please check the app configuration.';
    }
    return 'Something went wrong. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}

// ------------------------------------------------------------------ teams --

export async function listTeams(): Promise<TeamRow[]> {
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function createTeam(input: { name: string; short_name?: string }): Promise<TeamRow> {
  const { data, error } = await supabase
    .from('teams')
    .insert({ name: input.name.trim(), short_name: input.short_name?.trim() || null })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateTeam(id: string, input: { name: string; short_name?: string }): Promise<TeamRow> {
  const { data, error } = await supabase
    .from('teams')
    .update({ name: input.name.trim(), short_name: input.short_name?.trim() || null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Delete a team and team-owned records without deleting player rows. */
export async function deleteTeam(id: string): Promise<void> {
  const { data: matches, error: matchesError } = await supabase
    .from('matches')
    .select('id')
    .or(`team_a_id.eq.${id},team_b_id.eq.${id}`);
  if (matchesError) throw matchesError;

  const matchIds = (matches ?? []).map((match) => match.id);
  if (matchIds.length > 0) {
    const { error } = await supabase.from('matches').delete().in('id', matchIds);
    if (error) throw error;
  }

  const { error: membershipsError } = await supabase.from('team_players').delete().eq('team_id', id);
  if (membershipsError) throw membershipsError;
  const { error: tournamentTeamsError } = await supabase
    .from('tournament_teams')
    .delete()
    .eq('team_id', id);
  if (tournamentTeamsError) throw tournamentTeamsError;
  const { error: teamError } = await supabase.from('teams').delete().eq('id', id);
  if (teamError) throw teamError;
}

export async function listTeamPlayers(teamId: string): Promise<PlayerRow[]> {
  const { data, error } = await supabase
    .from('team_players')
    .select('player:players!team_players_player_id_fkey(*)')
    .eq('team_id', teamId)
    .returns<{ player: PlayerRow | null }[]>();
  if (error) throw error;
  return (data ?? [])
    .map((r) => r.player)
    .filter((p): p is PlayerRow => p !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function addPlayerToTeam(teamId: string, playerId: string, jerseyNumber?: number): Promise<void> {
  const { error } = await supabase
    .from('team_players')
    .upsert(
      { team_id: teamId, player_id: playerId, jersey_number: jerseyNumber ?? null },
      { onConflict: 'team_id,player_id' },
    );
  if (error) throw error;
}

export async function removePlayerFromTeam(teamId: string, playerId: string): Promise<void> {
  const { error } = await supabase
    .from('team_players')
    .delete()
    .eq('team_id', teamId)
    .eq('player_id', playerId);
  if (error) throw error;
}

// ---------------------------------------------------------------- players --

export async function listPlayers(page = 0, pageSize = 100): Promise<PlayerRow[]> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .order('name')
    .range(page * pageSize, (page + 1) * pageSize - 1);
  if (error) throw error;
  return data ?? [];
}

export interface NewPlayerInput {
  name: string;
  role: PlayerRow['role'];
  batting_style: PlayerRow['batting_style'];
  bowling_style: PlayerRow['bowling_style'];
}

export async function createPlayer(input: NewPlayerInput): Promise<PlayerRow> {
  const { data, error } = await supabase
    .from('players')
    .insert({
      name: input.name.trim(),
      role: input.role,
      batting_style: input.batting_style,
      bowling_style: input.bowling_style,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updatePlayer(id: string, patch: Partial<NewPlayerInput>): Promise<void> {
  const { error } = await supabase.from('players').update(patch).eq('id', id);
  if (error) throw error;
}

// ------------------------------------------------------------- tournaments --

export async function listTournaments(): Promise<TournamentRow[]> {
  const { data, error } = await supabase.from('tournaments').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createTournament(name: string, season?: string): Promise<TournamentRow> {
  const { data, error } = await supabase
    .from('tournaments')
    .insert({ name: name.trim(), season: season?.trim() || null })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function addTeamToTournament(tournamentId: string, teamId: string): Promise<void> {
  const { error } = await supabase
    .from('tournament_teams')
    .upsert({ tournament_id: tournamentId, team_id: teamId }, { onConflict: 'tournament_id,team_id' });
  if (error) throw error;
}

// ---------------------------------------------------------------- matches --

export interface MatchSummary extends MatchRow {
  team_a: Pick<TeamRow, 'id' | 'name' | 'short_name' | 'logo_url'>;
  team_b: Pick<TeamRow, 'id' | 'name' | 'short_name' | 'logo_url'>;
}

export async function listMatches(options?: {
  statuses?: MatchRow['status'][];
  limit?: number;
}): Promise<MatchSummary[]> {
  let query = supabase
    .from('matches')
    .select('*, team_a:teams!matches_team_a_id_fkey(id,name,short_name,logo_url), team_b:teams!matches_team_b_id_fkey(id,name,short_name,logo_url)')
    .order('created_at', { ascending: false });
  if (options?.statuses?.length) {
    query = query.in('status', options.statuses);
  }
  if (options?.limit) query = query.limit(options.limit);
  const { data, error } = await query.returns<MatchSummary[]>();
  if (error) throw error;
  return data ?? [];
}

export async function getMatch(id: string): Promise<MatchSummary | null> {
  const { data, error } = await supabase
    .from('matches')
    .select('*, team_a:teams!matches_team_a_id_fkey(id,name,short_name,logo_url), team_b:teams!matches_team_b_id_fkey(id,name,short_name,logo_url)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as MatchSummary | null) ?? null;
}

export interface CreateMatchInput {
  tournament_id?: string | null;
  team_a_id: string;
  team_b_id: string;
  overs_limit: number;
  venue?: string | null;
  toss_winner_id: string;
  toss_decision: TossDecision;
}

export async function createMatch(input: CreateMatchInput): Promise<MatchRow> {
  const { data, error } = await supabase
    .from('matches')
    .insert({
      tournament_id: input.tournament_id ?? null,
      team_a_id: input.team_a_id,
      team_b_id: input.team_b_id,
      overs_limit: input.overs_limit,
      venue: input.venue?.trim() || null,
      toss_winner_id: input.toss_winner_id,
      toss_decision: input.toss_decision,
      status: 'upcoming',
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function setPlayingXI(matchId: string, entries: MatchPlayerRow[]): Promise<void> {
  const { error } = await supabase.from('match_players').upsert(entries, {
    onConflict: 'match_id,player_id',
  });
  if (error) throw error;
}

export async function getPlayingXI(matchId: string): Promise<(MatchPlayerRow & { player: PlayerRow })[]> {
  const { data, error } = await supabase
    .from('match_players')
    .select('*, player:players(*)')
    .eq('match_id', matchId)
    .returns<{ match_id: string; team_id: string; player: PlayerRow }[]>();
  if (error) throw error;
  return (data ?? []).map((r) => ({
    match_id: r.match_id,
    team_id: r.team_id,
    player_id: r.player.id,
    jersey_number: null,
    player: r.player,
  }));
}

export async function updateMatch(id: string, patch: Partial<MatchRow>): Promise<void> {
  const { error } = await supabase.from('matches').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteMatch(id: string): Promise<void> {
  const { error } = await supabase.from('matches').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------- innings --

export async function listInnings(matchId: string): Promise<InningsRow[]> {
  const { data, error } = await supabase
    .from('innings')
    .select('*')
    .eq('match_id', matchId)
    .order('number');
  if (error) throw error;
  return data ?? [];
}

export async function upsertInnings(row: InningsRow): Promise<void> {
  const { error } = await supabase
    .from('innings')
    .upsert(row, { onConflict: 'match_id,number' });
  if (error) throw error;
}

// -------------------------------------------------------------- deliveries --

export async function listDeliveries(matchId: string): Promise<DeliveryRow[]> {
  const { data, error } = await supabase
    .from('deliveries')
    .select('*')
    .eq('match_id', matchId)
    .order('sequence_no');
  if (error) throw error;
  return data ?? [];
}

export async function insertDelivery(row: DeliveryRow): Promise<void> {
  const { error } = await supabase
    .from('deliveries')
    .upsert(row, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteDelivery(id: string): Promise<void> {
  const { error } = await supabase.from('deliveries').delete().eq('id', id);
  if (error) throw error;
}

// ----------------------------------------------------------------- badges --

export async function listBadges(): Promise<BadgeRow[]> {
  const { data, error } = await supabase.from('badges').select('*').order('category');
  if (error) throw error;
  return data ?? [];
}

export async function awardBadge(entry: PlayerBadgeRow): Promise<void> {
  const { error } = await supabase
    .from('player_badges')
    .upsert(entry, { onConflict: 'player_id,badge_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function listPlayerBadges(playerIds: string[]): Promise<PlayerBadgeRow[]> {
  if (playerIds.length === 0) return [];
  const { data, error } = await supabase
    .from('player_badges')
    .select('*')
    .in('player_id', playerIds)
    .order('earned_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listRecentBadges(
  limit = 5,
): Promise<(PlayerBadgeRow & { badge: BadgeRow; player_name: string })[]> {
  type Row = PlayerBadgeRow & { badge: BadgeRow | null; player: { name: string } | null };
  const { data, error } = await supabase
    .from('player_badges')
    .select('*, badge:badges(*), player:players(name)')
    .order('earned_at', { ascending: false })
    .limit(limit)
    .returns<Row[]>();
  if (error) throw error;
  return (data ?? [])
    .filter((r): r is Row & { badge: BadgeRow } => r.badge !== null)
    .map((r) => ({ ...r, player_name: r.player?.name ?? '' }));
}

export async function listTeamsByIds(ids: string[]): Promise<TeamRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('teams').select('*').in('id', ids);
  if (error) throw error;
  return data ?? [];
}

// ------------------------------------------------------- career analytics --

export interface CareerWindowEntry {
  match: MatchRow;
  innings: InningsRow[];
  deliveries: DeliveryRow[];
}

/**
 * Bounded window of recently completed matches with their innings and
 * deliveries — the basis for player statistics, rankings and trends.
 * Uses exactly three queries regardless of how many matches are loaded.
 */
export async function loadCareerWindow(matchLimit = 30): Promise<CareerWindowEntry[]> {
  const { data: matches, error } = await supabase
    .from('matches')
    .select('*')
    .in('status', ['completed', 'no_result'])
    .order('completed_at', { ascending: false, nullsFirst: false })
    .limit(matchLimit);
  if (error) throw error;
  const list = matches ?? [];
  if (list.length === 0) return [];

  const ids = list.map((m) => m.id);
  const [inningsRes, deliveriesRes] = await Promise.all([
    supabase.from('innings').select('*').in('match_id', ids),
    supabase.from('deliveries').select('*').in('match_id', ids).order('sequence_no'),
  ]);
  if (inningsRes.error) throw inningsRes.error;
  if (deliveriesRes.error) throw deliveriesRes.error;

  const inningsByMatch = new Map<string, InningsRow[]>();
  for (const row of (inningsRes.data ?? []) as InningsRow[]) {
    const arr = inningsByMatch.get(row.match_id) ?? [];
    arr.push(row);
    inningsByMatch.set(row.match_id, arr);
  }
  const deliveriesByMatch = new Map<string, DeliveryRow[]>();
  for (const row of (deliveriesRes.data ?? []) as DeliveryRow[]) {
    const arr = deliveriesByMatch.get(row.match_id) ?? [];
    arr.push(row);
    deliveriesByMatch.set(row.match_id, arr);
  }

  return list.map((match) => ({
    match,
    innings: inningsByMatch.get(match.id) ?? [],
    deliveries: deliveriesByMatch.get(match.id) ?? [],
  }));
}

export type { TeamPlayerRow };

export async function listPlayerNames(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const { data, error } = await supabase.from('players').select('id,name').in('id', ids);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const row of (data ?? []) as { id: string; name: string }[]) {
    out[row.id] = row.name;
  }
  return out;
}
