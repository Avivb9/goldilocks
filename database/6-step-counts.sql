-- Step 6: how many surveys were started, sent and paid for, as daily totals.
-- A total holds no person, project, address or device. Needs step 5. Safe to run twice.
--
-- To read the last 30 days, run this in the SQL Editor:  select * from saas.gl_funnel(30);

begin;

do $do$ begin
  if not exists (select 1 from saas.gl_steps where step >= 5) then raise exception 'Run 5-pay-per-project.sql first.'; end if;
end $do$;

create table if not exists saas.gl_counts (
  day date not null,
  event text not null check (event in ('survey_created', 'survey_launched', 'csv_imported', 'recommendation_viewed', 'checkout_started')),
  n integer not null default 0,
  primary key (day, event)
);
alter table saas.gl_counts enable row level security;

-- Adds one to today's total. Names it doesn't know are ignored, and a total stops at 100,000 a day.
create or replace function public.saas_gl_count(p_event text)
returns void
language sql
security definer
set search_path to ''
as $function$
  insert into saas.gl_counts as c (day, event, n)
  select (now() at time zone 'utc')::date, p_event, 1
  where p_event in ('survey_created', 'survey_launched', 'csv_imported', 'recommendation_viewed', 'checkout_started')
  on conflict (day, event) do update set n = least(c.n + 1, 100000)
$function$;
revoke all on function public.saas_gl_count(text) from public;
grant execute on function public.saas_gl_count(text) to anon, authenticated, service_role;

-- The steps in order. Answers and payments are counted from the real rows, not from what a browser reported.
create or replace function saas.gl_funnel(p_days integer default 30)
returns table (step text, total bigint)
language sql
stable
security definer
set search_path to ''
as $function$
  with since as (select now() - make_interval(days => p_days) as t),
  nth as (select r.created_at, row_number() over (partition by r.slug order by r.id) as k from saas.gl_responses r),
  counted as (select c.event, sum(c.n)::bigint as n from saas.gl_counts c, since where c.day >= (since.t at time zone 'utc')::date group by c.event)
  select x.step, x.total from (
    select 1 as at, 'survey_created' as step, coalesce((select n from counted where event = 'survey_created'), 0) as total
    union all select 2, 'survey_launched', coalesce((select n from counted where event = 'survey_launched'), 0)
    union all select 3, 'csv_imported', coalesce((select n from counted where event = 'csv_imported'), 0)
    union all select 4, 'answers_20', (select count(*) from nth, since where k = 20 and created_at >= since.t)
    union all select 5, 'answers_50', (select count(*) from nth, since where k = 50 and created_at >= since.t)
    union all select 6, 'recommendation_viewed', coalesce((select n from counted where event = 'recommendation_viewed'), 0)
    union all select 7, 'checkout_started', coalesce((select n from counted where event = 'checkout_started'), 0)
    union all select 8, 'paid', (select count(*) from saas.gl_purchases b, since where b.paid_at >= since.t and b.refunded_at is null)
    union all select 9, 'team_plans_now', (select count(*) from saas.accounts a where a.product = 'goldilocks' and a.plan = 'team' and a.status in ('active', 'past_due'))
  ) x order by x.at
$function$;
revoke all on function saas.gl_funnel(integer) from public;

insert into saas.gl_steps (step) values (6) on conflict do nothing;

commit;
