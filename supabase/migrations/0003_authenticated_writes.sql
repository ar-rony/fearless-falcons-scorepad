-- Public score data remains readable, but mutations require a signed-in user.
do $$
declare t text;
begin
  foreach t in array array[
    'teams','players','team_players','tournaments','tournament_teams',
    'matches','match_players','innings','deliveries','badges','player_badges'
  ] loop
    execute format('drop policy if exists %I on public.%I;', t || '_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (true) with check (true);',
      t || '_write', t);
  end loop;
end $$;
