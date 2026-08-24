-- Keep delivery ordering scoped to an innings and preserve run-out metadata.
alter table public.deliveries
  drop constraint if exists deliveries_match_id_sequence_no_key;

alter table public.deliveries
  add constraint deliveries_match_innings_sequence_no_key
  unique (match_id, innings_no, sequence_no);

alter table public.deliveries
  add column if not exists run_out_runs int
  check (run_out_runs is null or run_out_runs >= 0);
