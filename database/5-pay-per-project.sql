-- Step 5: one project can be paid for on its own, and a free account can try the Team plan once.
-- Needs step 4. Existing projects, surveys and answers are not touched. Safe to run twice.

begin;

do $do$ begin
  if not exists (select 1 from saas.gl_steps where step >= 4) then raise exception 'Run 4-shared-projects.sql first.'; end if;
end $do$;

-- One row for each payment. Card details stay with Stripe.
create table if not exists saas.gl_purchases (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  study_id text not null check (length(study_id) between 1 and 80),
  session text not null unique,
  payment text unique,
  amount integer not null check (amount >= 0),
  currency text not null check (currency ~ '^[a-z]{3}$'),
  paid_at timestamptz not null default now(),
  refunded_at timestamptz
);
alter table saas.gl_purchases enable row level security;
create index if not exists gl_purchases_user_idx on saas.gl_purchases (user_id, study_id);

-- How many answers one project can collect: what the plan allows, or 500 once the project is paid for.
create or replace function saas.gl_cap(p_owner uuid, p_study_id text)
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select greatest(
    case coalesce(saas.gl_plan_of(p_owner), 'free') when 'team' then 5000 when 'starter' then 500 else 50 end,
    case when exists (select 1 from saas.gl_purchases b where b.user_id = p_owner and b.study_id = p_study_id and b.refunded_at is null) then 500 else 0 end)
$function$;
revoke all on function saas.gl_cap(uuid, text) from public;

-- When payments first opened, with a test key and with the live one. Projects older than that stay unlocked.
create table if not exists saas.gl_sales (
  mode text primary key check (mode in ('test', 'live')),
  opened_at timestamptz not null default now()
);
alter table saas.gl_sales enable row level security;

-- The server asks this once everything else is ready. The first time sets the date, and it never moves after that.
create or replace function public.saas_server_open(p_product text, p_secret text, p_mode text)
returns timestamptz
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform saas.check_secret(p_product, p_secret);
  if p_product <> 'goldilocks' then raise exception 'unknown product'; end if;
  insert into saas.gl_sales (mode) values (p_mode) on conflict (mode) do nothing;
  return (select s.opened_at from saas.gl_sales s where s.mode = p_mode);
end $function$;

-- The projects the caller paid for.
create or replace function public.saas_gl_paid()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object('paid', coalesce((select jsonb_agg(distinct b.study_id) from saas.gl_purchases b where b.user_id = auth.uid() and b.refunded_at is null), '[]'::jsonb))
$function$;

-- The one free Team trial, for someone who began on Free.
create or replace function public.saas_gl_trial()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare a saas.accounts;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update saas.accounts x set plan = 'team', status = 'trialing', trial_ends_at = now() + interval '14 days', updated_at = now()
  where x.user_id = auth.uid() and x.product = 'goldilocks' and x.status = 'free' and x.trial_ends_at is null and x.stripe_subscription_id is null
  returning * into a;
  if not found then raise exception 'trial used'; end if;
  return saas.account_json(a);
end $function$;

-- Stripe reports payments to the server, and the server records them here. The same report can arrive more than once.
create or replace function public.saas_server_purchase(p_product text, p_secret text, p_user uuid, p_study_id text, p_session text, p_payment text, p_amount integer, p_currency text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare before boolean; added integer;
begin
  perform saas.check_secret(p_product, p_secret);
  if p_product <> 'goldilocks' then raise exception 'unknown product'; end if;
  before := exists (select 1 from saas.gl_purchases b where b.user_id = p_user and b.study_id = p_study_id and b.refunded_at is null and b.session <> p_session);
  insert into saas.gl_purchases (user_id, study_id, session, payment, amount, currency)
  values (p_user, p_study_id, p_session, p_payment, p_amount, lower(p_currency))
  on conflict (session) do nothing;
  get diagnostics added = row_count;
  -- A survey that is already out can collect more from now on.
  update saas.gl_surveys s set max_responses = greatest(s.max_responses, saas.gl_cap(p_user, p_study_id)) where s.owner = p_user and s.study_id = p_study_id;
  return jsonb_build_object('added', added = 1, 'twice', before and added = 1);
end $function$;

-- A full refund locks the project again. False when the payment is not known here.
create or replace function public.saas_server_refund(p_product text, p_secret text, p_payment text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare b saas.gl_purchases;
begin
  perform saas.check_secret(p_product, p_secret);
  update saas.gl_purchases x set refunded_at = coalesce(x.refunded_at, now()) where x.payment = p_payment returning * into b;
  if not found then return false; end if;
  update saas.gl_surveys s set max_responses = saas.gl_cap(b.user_id, b.study_id) where s.owner = b.user_id and s.study_id = b.study_id;
  return true;
end $function$;

-- As in step 4, with the limit of a paid project.
create or replace function public.saas_gl_publish(p_slug text, p_study_id text, p_survey jsonb, p_status text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare cap integer; who uuid := saas.gl_owner_of(p_study_id);
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if saas.gl_plan_of(who) is null then raise exception 'no account'; end if;
  cap := saas.gl_cap(who, p_study_id);
  -- Someone who was invited to one project can't reach the owner's other surveys through it.
  if exists (select 1 from saas.gl_surveys s where s.slug = p_slug and (s.owner <> who or (who <> auth.uid() and s.study_id <> p_study_id))) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  insert into saas.gl_surveys (slug, owner, study_id, survey, status, max_responses)
  values (p_slug, who, p_study_id, p_survey, p_status, cap)
  on conflict (slug) do update set survey = excluded.survey, status = excluded.status, max_responses = excluded.max_responses, updated_at = now();
  return jsonb_build_object('slug', p_slug, 'maxResponses', cap);
end $function$;

do $do$
declare f text;
begin
  -- For signed-in people.
  foreach f in array array['saas_gl_trial()', 'saas_gl_publish(text, text, jsonb, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  -- For everyone, and for the server, which has to know the secret.
  foreach f in array array['saas_gl_paid()', 'saas_server_open(text, text, text)', 'saas_server_purchase(text, text, uuid, text, text, text, integer, text)', 'saas_server_refund(text, text, text)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $do$;

insert into saas.gl_steps (step) values (5) on conflict do nothing;

commit;
