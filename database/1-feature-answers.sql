-- Step 1: surveys can ask which features must be included and which are worth paying extra for.
-- Existing surveys and answers are not touched. Safe to run twice.

begin;

-- Keeps only the picks that are really in the survey, so nobody can store anything else through a public link.
create or replace function saas.gl_picked(p_picked jsonb, p_features jsonb)
returns jsonb
language sql
immutable
set search_path to ''
as $function$
  select coalesce(jsonb_agg(f->'id'), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_features) = 'array' then p_features else '[]'::jsonb end) f
  where jsonb_typeof(p_picked) = 'array' and p_picked ? (f->>'id')
$function$;

revoke all on function saas.gl_picked(jsonb, jsonb) from public;

-- The same function as before, plus must and extra when the survey asks for them.
create or replace function public.saas_gl_respond(p_slug text, p_answer jsonb)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare s saas.gl_surveys; n integer; v numeric[]; a jsonb;
begin
  select * into s from saas.gl_surveys where slug = p_slug;
  if not found or s.status <> 'fielding' then return false; end if;
  select count(*) into n from saas.gl_responses where slug = p_slug;
  if n >= s.max_responses then return false; end if;
  v := array[(p_answer->>'tooCheap')::numeric, (p_answer->>'cheap')::numeric, (p_answer->>'expensive')::numeric, (p_answer->>'tooExpensive')::numeric];
  if not (v[1] > 0 and v[1] < v[2] and v[2] < v[3] and v[3] < v[4] and v[4] < 1e7) then raise exception 'invalid answer'; end if;
  if coalesce(p_answer->>'segment','') not in ('smb','mid','ent') then raise exception 'invalid segment'; end if;
  a := jsonb_build_object('segment', p_answer->>'segment', 'tooCheap', v[1], 'cheap', v[2], 'expensive', v[3], 'tooExpensive', v[4]);
  if jsonb_typeof(s.survey->'features') = 'array' and jsonb_array_length(s.survey->'features') > 0 then
    a := a || jsonb_build_object(
      'must', saas.gl_picked(p_answer->'must', s.survey->'features'),
      'extra', saas.gl_picked(p_answer->'extra', s.survey->'features'));
  end if;
  insert into saas.gl_responses (slug, answer) values (p_slug, a);
  return true;
end $function$;

revoke all on function public.saas_gl_respond(text, jsonb) from public;
grant execute on function public.saas_gl_respond(text, jsonb) to anon, authenticated, service_role;

-- Remembers which of these files have run, and tells the app.
create table if not exists saas.gl_steps (step integer primary key, ran_at timestamptz not null default now());
alter table saas.gl_steps enable row level security;
insert into saas.gl_steps (step) values (1) on conflict do nothing;

create or replace function public.saas_gl_version()
returns integer
language sql
stable
security definer
set search_path to ''
as $function$ select coalesce(max(step), 0) from saas.gl_steps $function$;

revoke all on function public.saas_gl_version() from public;
grant execute on function public.saas_gl_version() to anon, authenticated, service_role;

commit;
