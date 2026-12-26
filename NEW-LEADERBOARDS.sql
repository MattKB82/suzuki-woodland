-- New courses only. Existing tables and RPCs are untouched.
begin;
create schema if not exists sfr_new_courses;
create table if not exists sfr_new_courses.scores (
  course text not null check (course in ('hamamatsu','greenlane-v2')),
  bike text not null check (bike in ('4s','800de')),
  name text not null check (char_length(name) between 1 and 24),
  name_key text not null,
  ms integer not null check (ms between 12000 and 3600000),
  primary key (course,bike,name_key)
);
alter table sfr_new_courses.scores enable row level security;
revoke all on schema sfr_new_courses from public, anon, authenticated;
revoke all on sfr_new_courses.scores from public, anon, authenticated;
create or replace function public.sfr_new_course_submit(p_course text,p_bike text,p_name text,p_ms integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n text := pg_catalog.btrim(p_name);
begin
  if p_course is null or p_course not in ('hamamatsu','greenlane-v2')
    or p_bike is null or p_bike not in ('4s','800de')
    or n is null or char_length(n) not between 1 and 24
    or p_ms is null or p_ms not between 12000 and 3600000 then
    raise exception 'Invalid score';
  end if;
  insert into sfr_new_courses.scores as s(course,bike,name,name_key,ms)
  values(p_course,p_bike,n,pg_catalog.lower(n),p_ms)
  on conflict(course,bike,name_key) do update set ms=excluded.ms,name=excluded.name
  where excluded.ms<s.ms;
  return jsonb_build_object('ok',true);
end; $$;
create or replace function public.sfr_new_course_board(p_course text,p_name text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('entries',coalesce(jsonb_agg(jsonb_build_object('bike',q.bike,'name',q.name,'ms',q.ms) order by q.ms),'[]'::jsonb))
  from (select bike,name,ms from sfr_new_courses.scores where course=p_course order by ms limit 1000) q;
$$;
revoke all on function public.sfr_new_course_submit(text,text,text,integer) from public;
revoke all on function public.sfr_new_course_board(text,text) from public;
grant execute on function public.sfr_new_course_submit(text,text,text,integer) to anon,authenticated;
grant execute on function public.sfr_new_course_board(text,text) to anon,authenticated;
commit;
