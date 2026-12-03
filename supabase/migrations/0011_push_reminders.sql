-- =========================================================
-- Depo · Phase 10 · Push subscriptions, reminder settings, hourly reminder job
-- BEFORE running: deploy "send-reminders" and create the cron secret in Vault (see instructions).
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Tables
-- One row per device that allows notifications (a phone, a laptop browser...)
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- How often I want to be reminded about money I owe
create table public.reminder_settings (
  user_id      uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  enabled      boolean not null default false,
  frequency    text not null default 'daily' check (frequency in ('twice_daily', 'daily', 'weekly', 'custom')),
  custom_hours int not null default 48 check (custom_hours between 1 and 720),
  last_sent_at timestamptz,
  updated_at   timestamptz not null default now()
);

create trigger reminder_settings_set_updated_at
  before update on public.reminder_settings
  for each row execute function public.set_updated_at();

-- 2. Table privileges (RLS below: only your own rows)
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

revoke all on public.reminder_settings from anon, authenticated;
grant select on public.reminder_settings to authenticated;
grant insert (user_id, enabled, frequency, custom_hours) on public.reminder_settings to authenticated;
-- user_id is included because an upsert's "ON CONFLICT DO UPDATE" sets it too (RLS keeps it = you)
grant update (user_id, enabled, frequency, custom_hours) on public.reminder_settings to authenticated;
grant all on public.reminder_settings to service_role;

-- 3. Row Level Security
alter table public.push_subscriptions enable row level security;
alter table public.reminder_settings enable row level security;

create policy "push_subscriptions: owner can read"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "push_subscriptions: owner can delete"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "reminder_settings: owner can read"
  on public.reminder_settings for select to authenticated
  using (user_id = (select auth.uid()));

create policy "reminder_settings: owner can create"
  on public.reminder_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "reminder_settings: owner can change"
  on public.reminder_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 4. Save this device's subscription for me.
--    (If the same browser was used by another account before, it moves to me.)
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not logged in'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
end $$;

-- 5. What a user owes, per person and currency (used by the reminder function only)
create function public.debts_summary_for(p_user uuid)
returns table (other_id uuid, other_name text, currency text, amount numeric)
language sql stable security definer set search_path = '' as $$
  with entries as (
    select s.user_id as debtor, e.paid_by as creditor, s.share as amount, e.currency
    from public.expenses e join public.expense_splits s on s.expense_id = e.id
    where s.user_id <> e.paid_by and p_user in (s.user_id, e.paid_by)
    union all
    select l.borrower_id, l.lender_id, l.amount, l.currency
    from public.loans l where p_user in (l.borrower_id, l.lender_id)
    union all
    select st.to_user, st.from_user, st.amount, st.currency
    from public.settlements st where p_user in (st.from_user, st.to_user)
  ), nets as (
    select case when debtor = p_user then creditor else debtor end as other_id,
           currency,
           sum(case when debtor = p_user then amount else -amount end) as amount
    from entries group by 1, 2
  )
  select n.other_id, coalesce(nullif(p.full_name, ''), p.username), n.currency, round(n.amount, 2)
  from nets n join public.profiles p on p.id = n.other_id
  where n.amount > 0.004
  order by n.amount desc;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated, service_role;
-- Only the server (Edge Function) may read anyone's debt summary
revoke execute on function public.debts_summary_for(uuid) from public, anon, authenticated;
grant execute on function public.debts_summary_for(uuid) to service_role;

-- 6. Every hour: ask send-reminders to notify everyone whose reminder is due.
--    The secret comes from Supabase Vault, so it is never written in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'depo-send-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url     := 'https://ufftpfpwnxbefcxiyssu.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'depo_cron_secret')
               ),
    body    := '{}'::jsonb
  );
  $$
);
