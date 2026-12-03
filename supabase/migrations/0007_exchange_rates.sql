-- =========================================================
-- Depo · Phase 6 · Exchange rates (cached, refreshed every 12 h)
-- BEFORE running: deploy the Edge Function "fx-rates" (see instructions).
-- Paste into Supabase → SQL Editor → Run. Safe to run more than once.
-- =========================================================

-- 1. Cache table: one row per base currency (we use USD as the base)
create table if not exists public.exchange_rates (
  base              text primary key check (base ~ '^[A-Z]{3}$'),
  rates             jsonb not null,        -- { "DZD": 134.5, "EUR": 0.92, ... } = units per 1 base
  source_updated_at timestamptz,           -- when the provider last updated its rates
  fetched_at        timestamptz not null default now()
);

-- 2. Table privileges: everyone logged in can READ rates; only the Edge Function (service_role) writes.
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.exchange_rates from anon, authenticated;
grant select on public.exchange_rates to authenticated;
grant all on public.exchange_rates to service_role;

-- 3. Row Level Security
alter table public.exchange_rates enable row level security;

drop policy if exists "exchange_rates: logged-in users can read" on public.exchange_rates;
create policy "exchange_rates: logged-in users can read"
  on public.exchange_rates for select to authenticated
  using (true);

-- 4. Schedule: call the fx-rates function every 12 hours (00:05 and 12:05 UTC)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'depo-fx-rates-refresh',
  '5 */12 * * *',
  $$
  select net.http_post(
    url     := 'https://ufftpfpwnxbefcxiyssu.supabase.co/functions/v1/fx-rates',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{}'::jsonb
  );
  $$
);

-- 5. Fill the cache right now (instead of waiting up to 12 h)
select net.http_post(
  url     := 'https://ufftpfpwnxbefcxiyssu.supabase.co/functions/v1/fx-rates',
  headers := '{"Content-Type": "application/json"}'::jsonb,
  body    := '{}'::jsonb
);
