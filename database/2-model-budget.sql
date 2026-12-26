-- Step 2: one hard monthly limit for everything the product spends on AI models.
-- The server sets money aside here before each model call and gets a no once the month's limit is reached.
-- Safe to run twice.

begin;

create table if not exists saas.spend (
  product text not null,
  period text not null,
  cents numeric not null default 0 check (cents >= 0),
  primary key (product, period)
);
alter table saas.spend enable row level security;

-- Adds to this month's total and returns it, or returns -1 and adds nothing when that would go over the limit.
-- A negative amount gives back what a call did not use.
create or replace function public.saas_server_spend(p_product text, p_secret text, p_cents numeric, p_limit numeric)
returns numeric
language plpgsql
security definer
set search_path to ''
as $function$
declare m text := to_char(now() at time zone 'utc', 'YYYY-MM'); total numeric;
begin
  perform saas.check_secret(p_product, p_secret);
  if p_cents is null or p_limit is null or p_cents = 'NaN'::numeric or p_limit = 'NaN'::numeric then raise exception 'invalid amount'; end if;
  insert into saas.spend (product, period) values (p_product, m) on conflict do nothing;
  update saas.spend s set cents = greatest(0, s.cents + p_cents)
  where s.product = p_product and s.period = m and (p_cents <= 0 or s.cents + p_cents <= p_limit)
  returning s.cents into total;
  return coalesce(total, -1);
end $function$;

revoke all on function public.saas_server_spend(text, text, numeric, numeric) from public;
grant execute on function public.saas_server_spend(text, text, numeric, numeric) to anon, authenticated, service_role;

insert into saas.gl_steps (step) values (2) on conflict do nothing;

commit;
