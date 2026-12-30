-- Step 4: people on the Team plan can invite others to work in the same project.
-- Needs step 3. Existing projects, surveys and answers are not touched. Safe to run twice.

begin;

do $do$ begin
  if not exists (select 1 from saas.gl_steps where step >= 3) then raise exception 'Run 3-share-recommendation.sql first.'; end if;
end $do$;

-- The shared copy of a project. Each part remembers the version it last changed in, so two people can
-- work on different parts at the same time and nobody's work is replaced without their app knowing.
create table if not exists saas.gl_projects (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  study_id text not null check (length(study_id) between 1 and 80),
  data jsonb not null,
  version integer not null default 1,
  parts jsonb not null default '{}',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (owner, study_id)
);
alter table saas.gl_projects enable row level security;

create table if not exists saas.gl_members (
  id bigserial primary key,
  project uuid not null references saas.gl_projects(id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 5 and 200),
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  user_id uuid references auth.users(id) on delete cascade,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  sent_at timestamptz,
  sent integer not null default 0,
  unique (project, email),
  unique (project, user_id)
);
alter table saas.gl_members enable row level security;
create index if not exists gl_members_user_idx on saas.gl_members (user_id);

create or replace function saas.gl_plan_of(p_user uuid)
returns text language sql stable security definer set search_path to ''
as $function$ select saas.account_json(a)->>'effective' from saas.accounts a where a.user_id = p_user and a.product = 'goldilocks' $function$;
revoke all on function saas.gl_plan_of(uuid) from public;

-- Whose project this is: the person who shared it when the caller was invited, or else the caller.
create or replace function saas.gl_owner_of(p_study_id text)
returns uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce((
    select p.owner from saas.gl_projects p join saas.gl_members m on m.project = p.id
    where p.study_id = p_study_id and m.user_id = auth.uid() limit 1), auth.uid())
$function$;
revoke all on function saas.gl_owner_of(text) from public;

-- 'owner', 'member' or null.
create or replace function saas.gl_role_in(p_project uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when exists (select 1 from saas.gl_projects p where p.id = p_project and p.owner = auth.uid()) then 'owner'
    when exists (select 1 from saas.gl_members m where m.project = p_project and m.user_id = auth.uid()) then 'member'
  end
$function$;
revoke all on function saas.gl_role_in(uuid) from public;

create or replace function saas.gl_name_of(p_user uuid)
returns text language sql stable security definer set search_path to ''
as $function$ select coalesce(nullif(a.name, 'New user'), a.email) from saas.accounts a where a.user_id = p_user and a.product = 'goldilocks' $function$;
revoke all on function saas.gl_name_of(uuid) from public;

-- Puts a project where invited people can reach it. Calling it again returns the one that is there.
create or replace function public.saas_gl_team_start(p_study_id text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare p saas.gl_projects;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if saas.gl_owner_of(p_study_id) <> auth.uid() then raise exception 'not the owner' using errcode = '42501'; end if;
  if coalesce(saas.gl_plan_of(auth.uid()), 'free') <> 'team' then raise exception 'team plan needed'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text) > 4000000 then raise exception 'invalid project'; end if;
  insert into saas.gl_projects (owner, study_id, data, updated_by) values (auth.uid(), p_study_id, p_data, auth.uid())
  on conflict (owner, study_id) do nothing;
  select * into p from saas.gl_projects x where x.owner = auth.uid() and x.study_id = p_study_id;
  return jsonb_build_object('id', p.id, 'version', p.version);
end $function$;

-- Everyone in a project. Invite links are only shown to its owner.
create or replace function public.saas_gl_team(p_project uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'role', saas.gl_role_in(p.id),
    'owner', saas.gl_name_of(p.owner),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'email', m.email, 'name', case when m.joined_at is not null then saas.gl_name_of(m.user_id) end,
        'joined', m.joined_at is not null, 'you', coalesce(m.user_id = auth.uid(), false),
        'expired', m.joined_at is null and m.invited_at < now() - interval '14 days', 'sentAt', m.sent_at,
        'token', case when p.owner = auth.uid() and m.joined_at is null then m.token end) order by m.id)
      from saas.gl_members m where m.project = p.id), '[]'::jsonb))
  from saas.gl_projects p where p.id = p_project and saas.gl_role_in(p.id) is not null
$function$;

-- Invites an address, or gives someone who has not joined yet a fresh link for another 14 days.
create or replace function public.saas_gl_invite(p_project uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare m saas.gl_members; e text := lower(btrim(coalesce(p_email, '')));
begin
  if saas.gl_role_in(p_project) is distinct from 'owner' then raise exception 'not the owner' using errcode = '42501'; end if;
  if coalesce(saas.gl_plan_of(auth.uid()), 'free') <> 'team' then raise exception 'team plan needed'; end if;
  if e !~ '^[^@\s<>"'',;]+@[^@\s<>"'',;]+\.[a-z0-9-]{2,}$' or length(e) > 200 then raise exception 'invalid email'; end if;
  if e = (select lower(u.email) from auth.users u where u.id = auth.uid()) then raise exception 'that is you'; end if;
  if (select count(*) from saas.gl_members x where x.project = p_project and x.email <> e) >= 25 then raise exception 'project full'; end if;
  insert into saas.gl_members as t (project, email, token) values (p_project, e, replace(gen_random_uuid()::text, '-', ''))
  on conflict (project, email) do update
    set token = case when t.joined_at is null and t.invited_at < now() - interval '14 days' then excluded.token else t.token end,
        invited_at = case when t.joined_at is null then now() else t.invited_at end
  returning * into m;
  return jsonb_build_object('id', m.id, 'email', m.email, 'joined', m.joined_at is not null, 'token', case when m.joined_at is null then m.token end);
end $function$;

-- The owner takes someone out, or someone leaves.
create or replace function public.saas_gl_uninvite(p_member bigint)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from saas.gl_members m where m.id = p_member and auth.uid() is not null
    and (m.user_id = auth.uid() or saas.gl_role_in(m.project) = 'owner');
  return found;
end $function$;

-- Stops sharing for everyone. The owner's app keeps the project.
create or replace function public.saas_gl_team_end(p_project uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from saas.gl_projects p where p.id = p_project and p.owner = auth.uid();
  return found;
end $function$;

-- What an invite link says before anyone signs in.
create or replace function public.saas_gl_invited(p_token text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('project', coalesce(p.data->>'name', 'a pricing project'), 'from', saas.gl_name_of(p.owner), 'studyId', case when m.user_id = auth.uid() or p.owner = auth.uid() then p.study_id end,
    'state', case when m.joined_at is not null then 'used' when m.invited_at < now() - interval '14 days' then 'expired' else 'open' end)
  from saas.gl_members m join saas.gl_projects p on p.id = m.project where m.token = p_token
$function$;

-- Uses an invite. Each link works once.
create or replace function public.saas_gl_join(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare m saas.gl_members; p saas.gl_projects;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from saas.accounts a where a.user_id = auth.uid() and a.product = 'goldilocks') then raise exception 'no account'; end if;
  select * into m from saas.gl_members x where x.token = p_token for update;
  if not found then raise exception 'no invite'; end if;
  select * into p from saas.gl_projects x where x.id = m.project;
  if p.owner <> auth.uid() and m.user_id is distinct from auth.uid() then
    if m.joined_at is not null then raise exception 'invite used'; end if;
    if m.invited_at < now() - interval '14 days' then raise exception 'invite expired'; end if;
    if exists (select 1 from saas.gl_members x where x.project = p.id and x.user_id = auth.uid()) then
      delete from saas.gl_members x where x.id = m.id;
    else
      -- An invite must never take over a project of the person who opens it.
      if exists (select 1 from saas.gl_projects x where x.owner = auth.uid() and x.study_id = p.study_id)
        or exists (select 1 from saas.gl_surveys x where x.owner = auth.uid() and x.study_id = p.study_id)
        or exists (select 1 from saas.gl_shares x where x.owner = auth.uid() and x.study_id = p.study_id)
        or saas.gl_owner_of(p.study_id) <> auth.uid() then raise exception 'project exists'; end if;
      update saas.gl_members x set user_id = auth.uid(), joined_at = now() where x.id = m.id;
    end if;
  end if;
  return jsonb_build_object('id', p.id, 'studyId', p.study_id, 'version', p.version, 'data', p.data, 'role', saas.gl_role_in(p.id), 'owner', saas.gl_name_of(p.owner));
end $function$;

-- Projects I can work in, for a new browser.
create or replace function public.saas_gl_projects()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'studyId', p.study_id, 'version', p.version, 'role', saas.gl_role_in(p.id), 'owner', saas.gl_name_of(p.owner)) order by p.updated_at desc), '[]'::jsonb)
  from saas.gl_projects p
  where auth.uid() is not null and (p.owner = auth.uid() or exists (select 1 from saas.gl_members m where m.project = p.id and m.user_id = auth.uid()))
$function$;

-- Only the parts that changed after a version.
create or replace function saas.gl_parts_after(p saas.gl_projects, p_version integer)
returns jsonb
language sql
stable
set search_path to ''
as $function$
  select coalesce(jsonb_object_agg(d.key, d.value), '{}'::jsonb) from jsonb_each(p.data) d
  where coalesce((p.parts->>d.key)::integer, 1) > coalesce(p_version, 0)
$function$;
revoke all on function saas.gl_parts_after(saas.gl_projects, integer) from public;

-- What others changed since the version I have. Null when the project is no longer shared with me.
create or replace function public.saas_gl_project_get(p_project uuid, p_version integer)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('version', p.version, 'at', p.updated_at, 'by', case when p.updated_by <> auth.uid() then saas.gl_name_of(p.updated_by) end,
    'parts', case when p.version > coalesce(p_version, 0) then saas.gl_parts_after(p, p_version) else '{}'::jsonb end)
  from saas.gl_projects p where p.id = p_project and saas.gl_role_in(p.id) is not null
$function$;

-- Saves the parts I changed. When someone else changed one of the same parts first, nothing is saved:
-- the answer holds their parts, and the app joins the two and tries again.
create or replace function public.saas_gl_project_put(p_project uuid, p_version integer, p_parts jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare p saas.gl_projects; theirs jsonb;
begin
  if saas.gl_role_in(p_project) is null then return null; end if;
  if jsonb_typeof(p_parts) is distinct from 'object' or p_version is null then raise exception 'invalid change'; end if;
  select * into p from saas.gl_projects x where x.id = p_project for update;
  if not found then return null; end if;
  theirs := saas.gl_parts_after(p, p_version);
  if exists (select 1 from jsonb_object_keys(p_parts) k where theirs ? k) then
    return jsonb_build_object('saved', false, 'version', p.version, 'parts', theirs, 'by', saas.gl_name_of(p.updated_by));
  end if;
  if length((p.data || p_parts)::text) > 4000000 then raise exception 'project too large'; end if;
  update saas.gl_projects x set data = p.data || p_parts, version = p.version + 1, updated_by = auth.uid(), updated_at = now(),
    parts = p.parts || (select coalesce(jsonb_object_agg(k, p.version + 1), '{}'::jsonb) from jsonb_object_keys(p_parts) k)
  where x.id = p.id;
  return jsonb_build_object('saved', true, 'version', p.version + 1, 'parts', theirs, 'by', saas.gl_name_of(p.updated_by));
end $function$;

-- For the server that sends the email: who to write to, or null when it should not be sent.
-- At most 5 emails for one invite, one every two minutes, and 60 a day for one owner.
create or replace function public.saas_server_invite(p_product text, p_secret text, p_user uuid, p_member bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare m saas.gl_members; p saas.gl_projects;
begin
  perform saas.check_secret(p_product, p_secret);
  select * into m from saas.gl_members x where x.id = p_member for update;
  if not found or m.joined_at is not null then return null; end if;
  select * into p from saas.gl_projects x where x.id = m.project and x.owner = p_user;
  if not found then return null; end if;
  if m.sent >= 5 or m.sent_at > now() - interval '2 minutes' then return jsonb_build_object('wait', true); end if;
  if (select count(*) from saas.gl_members x join saas.gl_projects y on y.id = x.project where y.owner = p_user and x.sent_at > now() - interval '1 day') >= 60 then
    return jsonb_build_object('wait', true);
  end if;
  update saas.gl_members x set sent = x.sent + 1, sent_at = now() where x.id = m.id;
  return jsonb_build_object('email', m.email, 'token', m.token, 'project', p.data->>'name', 'from', saas.gl_name_of(p.owner));
end $function$;

-- The same functions as before, now also for people invited to the project.
create or replace function public.saas_gl_publish(p_slug text, p_study_id text, p_survey jsonb, p_status text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare a saas.accounts; cap integer; eff text; who uuid := saas.gl_owner_of(p_study_id);
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into a from saas.accounts where user_id = who and product = 'goldilocks';
  if not found then raise exception 'no account'; end if;
  eff := saas.account_json(a)->>'effective';
  cap := case eff when 'team' then 5000 when 'starter' then 500 else 50 end;
  -- Someone who was invited to one project can't reach the owner's other surveys through it.
  if exists (select 1 from saas.gl_surveys s where s.slug = p_slug and (s.owner <> who or (who <> auth.uid() and s.study_id <> p_study_id))) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  insert into saas.gl_surveys (slug, owner, study_id, survey, status, max_responses)
  values (p_slug, who, p_study_id, p_survey, p_status, cap)
  on conflict (slug) do update set survey = excluded.survey, status = excluded.status, max_responses = excluded.max_responses, updated_at = now();
  return jsonb_build_object('slug', p_slug, 'maxResponses', cap);
end $function$;

create or replace function public.saas_gl_responses(p_slug text, p_after bigint)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(r.answer || jsonb_build_object('rid', r.id, 'submittedAt', r.created_at) order by r.id), '[]'::jsonb)
  from saas.gl_responses r join saas.gl_surveys s on s.slug = r.slug
  where r.slug = p_slug and auth.uid() is not null and s.owner = saas.gl_owner_of(s.study_id) and r.id > coalesce(p_after, 0)
$function$;

do $do$
declare f text;
begin
  -- For signed-in people.
  foreach f in array array[
    'saas_gl_team_start(text, jsonb)', 'saas_gl_team(uuid)', 'saas_gl_invite(uuid, text)', 'saas_gl_uninvite(bigint)', 'saas_gl_team_end(uuid)', 'saas_gl_join(text)',
    'saas_gl_projects()', 'saas_gl_project_get(uuid, integer)', 'saas_gl_project_put(uuid, integer, jsonb)',
    'saas_gl_publish(text, text, jsonb, text)', 'saas_gl_responses(text, bigint)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  -- For anyone with an invite link, and for the server, which has to know the secret.
  foreach f in array array['saas_gl_invited(text)', 'saas_server_invite(text, text, uuid, bigint)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $do$;

insert into saas.gl_steps (step) values (4) on conflict do nothing;

commit;
