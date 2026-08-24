-- =============================================================================
-- Fearless Falcons ScorePad — initial schema (0001)
-- Run once in the Supabase SQL Editor. Idempotent-ish: safe to re-run only on
-- an empty public schema. Do NOT run against existing data.
--
-- Security model:
--   * SELECT is public so viewers/spectators can read matches read-only.
--   * Writes are open to `anon` + `authenticated` because the app currently
--     has no auth provider enabled (anonymous sign-ins are disabled on this
--     project). When Supabase Auth is enabled, tighten the write policies by
--     replacing "to anon, authenticated" with "to authenticated" everywhere.
-- =============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- teams ----
create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  short_name  text,
  logo_url    text,
  created_at  timestamptz not null default now()
);

-- -------------------------------------------------------------- players ----
create table if not exists public.players (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  photo_url     text,
  role          text not null default 'all_rounder'
                check (role in ('batter', 'bowler', 'all_rounder', 'keeper')),
  batting_style text not null default 'right' check (batting_style in ('right', 'left')),
  bowling_style text not null default 'none'
                check (bowling_style in ('pace', 'spin', 'none')),
  created_at    timestamptz not null default now()
);

-- Players can belong to many teams.
create table if not exists public.team_players (
  team_id       uuid not null references public.teams(id) on delete cascade,
  player_id     uuid not null references public.players(id) on delete cascade,
  jersey_number int,
  primary key (team_id, player_id)
);

-- ---------------------------------------------------------- tournaments ----
create table if not exists public.tournaments (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  season       text,
  points_win   int not null default 2,
  points_tie   int not null default 1,
  points_loss  int not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists public.tournament_teams (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id       uuid not null references public.teams(id) on delete cascade,
  primary key (tournament_id, team_id)
);

-- -------------------------------------------------------------- matches ----
create table if not exists public.matches (
  id                 uuid primary key default gen_random_uuid(),
  tournament_id      uuid references public.tournaments(id) on delete set null,
  team_a_id          uuid not null references public.teams(id),
  team_b_id          uuid not null references public.teams(id),
  overs_limit        numeric(4,1) not null default 20 check (overs_limit > 0),
  venue              text,
  toss_winner_id     uuid references public.teams(id),
  toss_decision      text check (toss_decision in ('bat', 'bowl')),
  status             text not null default 'upcoming'
                     check (status in ('upcoming', 'live', 'completed', 'no_result')),
  winner_team_id     uuid references public.teams(id),
  result_type        text check (result_type in ('runs', 'wickets', 'tie', 'no_result')),
  result_margin      int,
  result_text        text,
  player_of_match_id uuid references public.players(id),
  started_at         timestamptz,
  completed_at       timestamptz,
  created_at         timestamptz not null default now(),
  check (team_a_id <> team_b_id)
);

-- Playing XI per match (a player appears for exactly one team per match).
create table if not exists public.match_players (
  match_id  uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  team_id   uuid not null references public.teams(id),
  primary key (match_id, player_id)
);

-- -------------------------------------------------------------- innings ----
-- runs / wickets / legal_balls are a denormalised snapshot maintained by the
-- scoring engine; deliveries remain the source of truth and any snapshot can
-- be rebuilt by replaying them.
create table if not exists public.innings (
  id              uuid primary key default gen_random_uuid(),
  match_id        uuid not null references public.matches(id) on delete cascade,
  number          int  not null check (number in (1, 2)),
  batting_team_id uuid not null references public.teams(id),
  bowling_team_id uuid not null references public.teams(id),
  status          text not null default 'in_progress'
                  check (status in ('in_progress', 'completed')),
  target          int,
  runs            int not null default 0,
  wickets         int not null default 0,
  legal_balls     int not null default 0,
  completed_at    timestamptz,
  unique (match_id, number)
);

-- ------------------------------------------------------------ deliveries ----
-- id is generated client-side so retries/offline queueing are idempotent.
-- sequence_no is strictly increasing within an innings and enforces ordering.
create table if not exists public.deliveries (
  id                  uuid primary key,
  match_id            uuid not null references public.matches(id) on delete cascade,
  innings_id          uuid not null references public.innings(id) on delete cascade,
  innings_no          int  not null,
  sequence_no         int  not null,
  over_number         int  not null check (over_number >= 0),
  ball_in_over        int  not null check (ball_in_over >= 1 or ball_in_over = 0),
  striker_id          uuid references public.players(id),
  non_striker_id      uuid references public.players(id),
  bowler_id           uuid not null references public.players(id),
  runs_off_bat        int  not null default 0 check (runs_off_bat >= 0),
  extra_type          text check (extra_type in ('wide','no_ball','bye','leg_bye','penalty')),
  extra_runs          int  not null default 0 check (extra_runs >= 0),
  total_runs          int  not null default 0 check (total_runs >= 0),
  is_legal            boolean not null default true,
  is_wicket           boolean not null default false,
  wicket_type         text check (wicket_type in
                        ('bowled','caught','lbw','run_out','stumped',
                         'hit_wicket','retired_hurt','retired_out','other')),
  dismissed_player_id uuid references public.players(id),
  fielder_id          uuid references public.players(id),
  run_out_runs        int check (run_out_runs is null or run_out_runs >= 0),
  created_at          timestamptz not null default now(),
  unique (match_id, innings_no, sequence_no)
);
create index if not exists idx_deliveries_innings on public.deliveries (innings_id, sequence_no);

-- ---------------------------------------------------------------- badges ----
create table if not exists public.badges (
  id          text primary key,               -- slug, e.g. 'half_century'
  name        text not null,
  description text not null,
  category    text not null check (category in ('batting','bowling','fielding','special'))
);

create table if not exists public.player_badges (
  player_id uuid not null references public.players(id) on delete cascade,
  badge_id  text not null references public.badges(id) on delete cascade,
  match_id  uuid references public.matches(id) on delete set null,
  earned_at timestamptz not null default now(),
  primary key (player_id, badge_id)
);

-- ============================================================ indexes ======
create index if not exists idx_matches_status   on public.matches (status, completed_at desc);
create index if not exists idx_match_players    on public.match_players (player_id);
create index if not exists idx_team_players     on public.team_players (player_id);
create index if not exists idx_player_badges    on public.player_badges (earned_at desc);

-- ============================================================== RLS ========
alter table public.teams             enable row level security;
alter table public.players           enable row level security;
alter table public.team_players      enable row level security;
alter table public.tournaments       enable row level security;
alter table public.tournament_teams  enable row level security;
alter table public.matches           enable row level security;
alter table public.match_players     enable row level security;
alter table public.innings           enable row level security;
alter table public.deliveries        enable row level security;
alter table public.badges            enable row level security;
alter table public.player_badges     enable row level security;

-- Public read access (viewers are read-only).
do $$
declare t text;
begin
  foreach t in array array[
    'teams','players','team_players','tournaments','tournament_teams',
    'matches','match_players','innings','deliveries','badges','player_badges'
  ] loop
    execute format(
      'drop policy if exists %I on public.%I;', t || '_read', t);
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true);',
      t || '_read', t);
    execute format(
      'drop policy if exists %I on public.%I;', t || '_write', t);
    execute format(
      'create policy %I on public.%I for all to anon, authenticated using (true) with check (true);',
      t || '_write', t);
  end loop;
end $$;

-- ========================================================== realtime =======
-- Add tables to the supabase_realtime publication so viewers get live updates.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
exception
  when duplicate_object then null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['matches','innings','deliveries','player_badges'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ============================================== seed badge definitions =====
insert into public.badges (id, name, description, category) values
  -- Batting
  ('first_run',          'First Run',            'Scored your first career run',            'batting'),
  ('half_century',       'Half Century',         'Scored 50+ runs in an innings',           'batting'),
  ('century',            'Century',              'Scored 100+ runs in an innings',          'batting'),
  ('five_sixes',         'Five Sixes',           'Hit 5 sixes in one innings',              'batting'),
  ('ten_sixes_career',   'Ten Sixes',            'Hit 10 sixes across your career',         'batting'),
  ('sr_150',             'Fast & Fearless',      'Innings strike rate of 150+',             'batting'),
  -- Bowling
  ('first_wicket',       'First Blood',          'Took your first career wicket',           'bowling'),
  ('three_wicket_haul',  'Three-Wicket Haul',    'Took 3 wickets in an innings',            'bowling'),
  ('five_wicket_haul',   'Five-Wicket Haul',     'Took 5 wickets in an innings',            'bowling'),
  ('hat_trick',          'Hat-trick',            'Took 3 wickets in 3 consecutive balls',   'bowling'),
  ('maiden_over',        'Maiden Over',          'Bowled a maiden over',                    'bowling'),
  -- Fielding
  ('three_catches',      'Safe Hands',           '3 catches in one innings',                'fielding'),
  ('five_catches_career','Catch Machine',        '5 catches across your career',            'fielding'),
  ('run_out_specialist', 'Run-Out Specialist',   '3 career run-out involvements',           'fielding'),
  -- Special
  ('player_of_match',    'Player of the Match',  'Named Player of the Match',               'special'),
  ('top_run_scorer',     'Top Run Scorer',       'Most runs in a completed match',          'special'),
  ('top_wicket_taker',   'Top Wicket Taker',     'Most wickets in a completed match',       'special'),
  ('consistency_king',   'Consistency King',     '30+ runs in 3 consecutive innings',       'special'),
  ('fearless_performer', 'Fearless Performer',   '50+ runs AND 3+ wickets in one match',    'special')
on conflict (id) do nothing;
