-- =========================================================
-- Depo · Fix · "403 Forbidden" when turning on Debt reminders
-- Safe to run more than once. Paste into Supabase → SQL Editor → Run.
--
-- Why: the app saves settings with an upsert (insert, or update if the row exists).
-- On conflict, Postgres runs "UPDATE SET user_id = …, enabled = …", so the UPDATE
-- permission must include user_id too. The policies below still force user_id to be YOU,
-- so nobody can move their settings onto someone else.
-- =========================================================

grant usage on schema public to anon, authenticated, service_role;

-- reminder_settings: read + insert + update your own row
revoke all on public.reminder_settings from anon, authenticated;
grant select on public.reminder_settings to authenticated;
grant insert (user_id, enabled, frequency, custom_hours) on public.reminder_settings to authenticated;
grant update (user_id, enabled, frequency, custom_hours) on public.reminder_settings to authenticated;
grant all on public.reminder_settings to service_role;

alter table public.reminder_settings enable row level security;

drop policy if exists "reminder_settings: owner can read" on public.reminder_settings;
create policy "reminder_settings: owner can read"
  on public.reminder_settings for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "reminder_settings: owner can create" on public.reminder_settings;
create policy "reminder_settings: owner can create"
  on public.reminder_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "reminder_settings: owner can change" on public.reminder_settings;
create policy "reminder_settings: owner can change"
  on public.reminder_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- push_subscriptions: the app reads/deletes its own rows directly; adding goes through
-- save_push_subscription() (security definer), so no insert/update grant is needed.
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions: owner can read" on public.push_subscriptions;
create policy "push_subscriptions: owner can read"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "push_subscriptions: owner can delete" on public.push_subscriptions;
create policy "push_subscriptions: owner can delete"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

grant execute on function public.save_push_subscription(text, text, text, text) to authenticated, service_role;
