-- A copy of what the live database had before the first numbered file, for tests only. Never run this on a real project.
create role anon;
create role authenticated;
create role service_role;
-- Supabase gives these roles every new public function by itself, so each step has to take that back where it matters.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema saas;
create table saas.accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  product text not null check (product = any (array['goldilocks','foil','tierly'])),
  email text, name text not null, company text, role text, meta jsonb not null default '{}',
  plan text not null, status text not null check (status = any (array['free','trialing','active','past_due','canceled'])),
  billing text not null default 'monthly' check (billing = any (array['monthly','annual'])),
  trial_ends_at timestamptz, stripe_customer_id text, stripe_subscription_id text, current_period_end timestamptz,
  cancel_at_period_end boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (user_id, product));
create table saas.gl_surveys (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,80}$'), owner uuid not null references auth.users(id) on delete cascade,
  study_id text not null, survey jsonb not null, status text not null check (status = any (array['draft','fielding','completed'])),
  max_responses integer not null default 50, updated_at timestamptz not null default now());
create table saas.gl_responses (id bigserial primary key, slug text not null references saas.gl_surveys(slug) on delete cascade, answer jsonb not null, created_at timestamptz not null default now());
create index gl_responses_slug_id_idx on saas.gl_responses (slug, id);
create table saas.secrets (product text primary key, secret text not null check (length(secret) >= 32));
create table saas.usage (user_id uuid not null references auth.users(id) on delete cascade, product text not null, period text not null, units integer not null default 0, primary key (user_id, product, period));
create table saas.workspaces (user_id uuid not null references auth.users(id) on delete cascade, product text not null, state jsonb not null, updated_at timestamptz not null default now(), primary key (user_id, product));
alter table saas.accounts enable row level security;
alter table saas.gl_surveys enable row level security;
alter table saas.gl_responses enable row level security;
alter table saas.secrets enable row level security;
alter table saas.usage enable row level security;
alter table saas.workspaces enable row level security;

create function saas.account_json(a saas.accounts) returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('product', a.product, 'email', a.email, 'name', a.name, 'company', a.company, 'role', a.role, 'meta', a.meta,
    'plan', a.plan, 'status', a.status, 'billing', a.billing, 'trialEndsAt', a.trial_ends_at, 'currentPeriodEnd', a.current_period_end, 'cancelAtPeriodEnd', a.cancel_at_period_end,
    'hasBilling', a.stripe_customer_id is not null,
    'effective', case when a.status in ('active','past_due') then a.plan when a.status = 'trialing' and a.trial_ends_at > now() then a.plan else 'free' end,
    'trialExpired', a.status = 'trialing' and a.trial_ends_at <= now(), 'createdAt', a.created_at) $$;
create function saas.check_secret(p_product text, p_secret text) returns void language plpgsql security definer set search_path to '' as $$
begin
  if p_secret is null or p_secret is distinct from (select s.secret from saas.secrets s where s.product = p_product) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
create function public.saas_gl_publish(p_slug text, p_study_id text, p_survey jsonb, p_status text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare a saas.accounts; cap integer; eff text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into a from saas.accounts where user_id = auth.uid() and product = 'goldilocks';
  if not found then raise exception 'no account'; end if;
  eff := saas.account_json(a)->>'effective';
  cap := case eff when 'team' then 5000 when 'starter' then 500 else 50 end;
  if exists (select 1 from saas.gl_surveys s where s.slug = p_slug and s.owner <> auth.uid()) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  insert into saas.gl_surveys (slug, owner, study_id, survey, status, max_responses)
  values (p_slug, auth.uid(), p_study_id, p_survey, p_status, cap)
  on conflict (slug) do update set survey = excluded.survey, status = excluded.status, max_responses = excluded.max_responses, updated_at = now();
  return jsonb_build_object('slug', p_slug, 'maxResponses', cap);
end $$;
create function public.saas_gl_respond(p_slug text, p_answer jsonb) returns boolean language sql as $$ select false $$;
create function public.saas_gl_responses(p_slug text, p_after bigint) returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(r.answer || jsonb_build_object('rid', r.id, 'submittedAt', r.created_at) order by r.id), '[]'::jsonb)
  from saas.gl_responses r join saas.gl_surveys s on s.slug = r.slug
  where r.slug = p_slug and s.owner = auth.uid() and r.id > coalesce(p_after, 0) $$;
