-- Run once in the Supabase SQL editor. Safe to rerun on game updates.
begin;

create schema if not exists woodland_scores;
revoke all on schema woodland_scores from public, anon, authenticated;

create table if not exists woodland_scores.laps (
  bike text not null check (bike in ('4s', '800de')),
  name text not null check (char_length(name) between 1 and 24),
  name_key text generated always as (lower(name)) stored,
  ms integer not null check (ms between 12000 and 3600000),
  primary key (bike, name_key)
);
alter table woodland_scores.laps enable row level security;
revoke all on woodland_scores.laps from public, anon, authenticated;

create index if not exists woodland_laps_by_time
  on woodland_scores.laps (bike, ms, name_key);

create or replace function public.woodland_board(p_name text default '')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with top_laps as (
    select laps.bike, laps.name, laps.name_key, laps.ms
    from (values ('4s'), ('800de')) as bikes(bike)
    cross join lateral (
      select bike, name, name_key, ms
      from woodland_scores.laps
      where bike = bikes.bike
      order by ms, name_key
      limit 50
    ) as laps
  ), selected as (
    select bike, name, name_key, ms from top_laps
    union
    select bike, name, name_key, ms
    from woodland_scores.laps
    where name_key = lower(p_name)
  )
  select jsonb_build_object('entries', coalesce(
    jsonb_agg(jsonb_build_object('bike', bike, 'name', name, 'ms', ms)
      order by ms, name_key, bike), '[]'::jsonb))
  from selected;
$$;

create or replace function public.woodland_submit(p_bike text, p_name text, p_ms integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text;
begin
  if p_name is null or octet_length(p_name) > 256 then
    raise exception 'Invalid rider name';
  end if;
  clean_name := btrim(regexp_replace(normalize(p_name, NFKC), '[[:space:]]+', ' ', 'g'));
  if char_length(clean_name) not between 1 and 24
      or clean_name !~ '^[[:alnum:] ._''’-]+$' then
    raise exception 'Invalid rider name';
  end if;
  if p_bike is null or p_bike not in ('4s', '800de')
      or p_ms is null or p_ms not between 12000 and 3600000 then
    raise exception 'Invalid bike or lap time';
  end if;
  insert into woodland_scores.laps as previous (bike, name, ms)
  values (p_bike, clean_name, p_ms)
  on conflict (bike, name_key) do update
    set ms = excluded.ms
    where excluded.ms < previous.ms;
end;
$$;

revoke all on function public.woodland_board(text) from public, anon, authenticated;
revoke all on function public.woodland_submit(text, text, integer) from public, anon, authenticated;
grant execute on function public.woodland_board(text) to anon, authenticated;
grant execute on function public.woodland_submit(text, text, integer) to anon, authenticated;

commit;
