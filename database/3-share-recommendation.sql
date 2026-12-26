-- Step 3: a recommendation can be opened from a link without an account, and readers can comment on a line.
-- Nothing that exists is touched. Safe to run twice.

begin;

-- One shared page per project. The page is a copy, so readers never reach the project or its raw answers.
create table if not exists saas.gl_shares (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  study_id text not null check (length(study_id) between 1 and 80),
  slug text not null unique check (slug ~ '^[0-9a-f]{32}$'),
  page jsonb not null,
  open boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (owner, study_id)
);
alter table saas.gl_shares enable row level security;

create table if not exists saas.gl_comments (
  id bigserial primary key,
  share_id bigint not null references saas.gl_shares(id) on delete cascade,
  line text not null,
  quote text not null,
  name text not null,
  body text not null,
  by_owner boolean not null default false,
  -- Lets the person who wrote it take it back. Never sent to anyone else.
  key uuid not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table saas.gl_comments enable row level security;
create index if not exists gl_comments_share_idx on saas.gl_comments (share_id, id);

-- Whose project this is. Until projects can be shared (step 4), always the person asking.
do $do$ begin
  if not exists (select 1 from saas.gl_steps where step >= 4) then
    create or replace function saas.gl_owner_of(p_study_id text)
    returns uuid language sql stable security definer set search_path to ''
    as $function$ select auth.uid() $function$;
  end if;
end $do$;
revoke all on function saas.gl_owner_of(text) from public;

create or replace function saas.gl_comments_of(p_share bigint)
returns jsonb
language sql
stable
set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'line', c.line, 'quote', c.quote, 'name', c.name, 'body', c.body, 'byOwner', c.by_owner, 'done', c.done, 'at', c.created_at) order by c.id), '[]'::jsonb)
  from saas.gl_comments c where c.share_id = p_share
$function$;
revoke all on function saas.gl_comments_of(bigint) from public;

-- Opens a link for a project, or puts the newest page behind the link it already has.
-- A link that was closed never works again: sharing once more makes a new one, with the old comments.
create or replace function public.saas_gl_share(p_study_id text, p_page jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare who uuid := saas.gl_owner_of(p_study_id); s saas.gl_shares; fresh text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from saas.accounts a where a.user_id = auth.uid() and a.product = 'goldilocks') then raise exception 'no account'; end if;
  if jsonb_typeof(p_page->'view') is distinct from 'object' or jsonb_typeof(p_page->'lines') is distinct from 'object' then raise exception 'invalid page'; end if;
  if length(p_page::text) > 200000 then raise exception 'page too large'; end if;
  if (select count(*) from saas.gl_shares x where x.owner = who and x.study_id <> p_study_id) >= 200 then raise exception 'too many pages'; end if;
  insert into saas.gl_shares as t (owner, study_id, slug, page) values (who, p_study_id, fresh, p_page)
  on conflict (owner, study_id) do update
    set page = excluded.page, updated_at = now(), slug = case when t.open then t.slug else excluded.slug end, open = true
  returning * into s;
  return jsonb_build_object('slug', s.slug, 'updatedAt', s.updated_at);
end $function$;

-- What the person who shared it sees: the link while it works, and every comment.
create or replace function public.saas_gl_share_state(p_study_id text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('slug', case when s.open then s.slug end, 'updatedAt', s.updated_at, 'stamp', s.page->>'stamp', 'lines', s.page->'lines', 'comments', saas.gl_comments_of(s.id))
  from saas.gl_shares s where s.owner = saas.gl_owner_of(p_study_id) and s.study_id = p_study_id
$function$;

-- Closes the link. With p_forget, for a project that is being deleted, the page and its comments go too.
create or replace function public.saas_gl_unshare(p_study_id text, p_forget boolean default false)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_forget then
    delete from saas.gl_shares s where s.owner = auth.uid() and s.study_id = p_study_id;
  else
    update saas.gl_shares s set open = false where s.owner = saas.gl_owner_of(p_study_id) and s.study_id = p_study_id and s.open;
  end if;
  return found;
end $function$;

-- The public page. Nothing but the copy that was shared and its comments.
create or replace function public.saas_gl_shared(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('view', s.page->'view', 'updatedAt', s.updated_at,
    'studyId', case when saas.gl_owner_of(s.study_id) = s.owner then s.study_id end,
    'comments', saas.gl_comments_of(s.id))
  from saas.gl_shares s where s.slug = p_slug and s.open
$function$;

-- Anyone with the link can comment on a line that is really on the page, or answer a comment (p_to),
-- even when its line has changed since.
create or replace function public.saas_gl_comment(p_slug text, p_line text, p_name text, p_body text, p_key uuid, p_to bigint default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  s saas.gl_shares; c saas.gl_comments; mine boolean; at_line text := p_line; quoted text;
  who text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 60);
  said text := btrim(coalesce(p_body, ''));
begin
  select * into s from saas.gl_shares x where x.slug = p_slug and x.open;
  if not found then raise exception 'closed'; end if;
  mine := auth.uid() is not null and saas.gl_owner_of(s.study_id) = s.owner;
  if p_to is null then
    quoted := left(s.page->'lines'->>p_line, 600);
  else
    select x.line, x.quote into at_line, quoted from saas.gl_comments x where x.id = p_to and x.share_id = s.id;
  end if;
  if quoted is null then raise exception 'no such line'; end if;
  if who = '' or said = '' or length(said) > 2000 or p_key is null then raise exception 'invalid comment'; end if;
  if (select count(*) from saas.gl_comments x where x.share_id = s.id) >= 500 then raise exception 'too many comments'; end if;
  if not mine and (select count(*) from saas.gl_comments x where x.share_id = s.id and not x.by_owner and x.created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'slow down';
  end if;
  insert into saas.gl_comments (share_id, line, quote, name, body, by_owner, key)
  values (s.id, at_line, quoted, who, said, mine, p_key) returning * into c;
  return (select x from jsonb_array_elements(saas.gl_comments_of(s.id)) x where (x->>'id')::bigint = c.id);
end $function$;

-- Ticks off a comment with all its answers, or opens them again. A new answer opens it by itself.
create or replace function public.saas_gl_comment_done(p_id bigint, p_done boolean)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  update saas.gl_comments c set done = coalesce(p_done, true) from saas.gl_comments t join saas.gl_shares s on s.id = t.share_id
  where t.id = p_id and c.share_id = t.share_id and c.line = t.line and c.quote = t.quote
    and auth.uid() is not null and saas.gl_owner_of(s.study_id) = s.owner;
  return found;
end $function$;

-- The person who wrote it, or whoever shared the page, can take a comment away.
create or replace function public.saas_gl_comment_delete(p_id bigint, p_key uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  delete from saas.gl_comments c using saas.gl_shares s
  where c.id = p_id and s.id = c.share_id and (c.key = p_key or (auth.uid() is not null and saas.gl_owner_of(s.study_id) = s.owner));
  return found;
end $function$;

-- Readers' comments since the last look, for the bell.
create or replace function public.saas_gl_new_comments(p_after bigint)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'studyId', c.study_id, 'name', c.name) order by c.id), '[]'::jsonb)
  from (
    select c.id, s.study_id, c.name from saas.gl_comments c join saas.gl_shares s on s.id = c.share_id
    where auth.uid() is not null and s.owner = saas.gl_owner_of(s.study_id) and not c.by_owner and c.id > coalesce(p_after, 0) order by c.id desc limit 50
  ) c
$function$;

revoke all on function public.saas_gl_share(text, jsonb) from public, anon, authenticated;
revoke all on function public.saas_gl_share_state(text) from public, anon, authenticated;
revoke all on function public.saas_gl_unshare(text, boolean) from public, anon, authenticated;
revoke all on function public.saas_gl_shared(text) from public, anon, authenticated;
revoke all on function public.saas_gl_comment(text, text, text, text, uuid, bigint) from public, anon, authenticated;
revoke all on function public.saas_gl_comment_done(bigint, boolean) from public, anon, authenticated;
revoke all on function public.saas_gl_comment_delete(bigint, uuid) from public, anon, authenticated;
revoke all on function public.saas_gl_new_comments(bigint) from public, anon, authenticated;
grant execute on function public.saas_gl_share(text, jsonb) to authenticated, service_role;
grant execute on function public.saas_gl_share_state(text) to authenticated, service_role;
grant execute on function public.saas_gl_unshare(text, boolean) to authenticated, service_role;
grant execute on function public.saas_gl_shared(text) to anon, authenticated, service_role;
grant execute on function public.saas_gl_comment(text, text, text, text, uuid, bigint) to anon, authenticated, service_role;
grant execute on function public.saas_gl_comment_done(bigint, boolean) to authenticated, service_role;
grant execute on function public.saas_gl_comment_delete(bigint, uuid) to anon, authenticated, service_role;
grant execute on function public.saas_gl_new_comments(bigint) to authenticated, service_role;

insert into saas.gl_steps (step) values (3) on conflict do nothing;

commit;
