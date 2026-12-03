-- =========================================================
-- Depo · Fix · Table privileges for profiles
-- Fixes "permission denied for table profiles". Safe to run more than once.
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

grant usage on schema public to anon, authenticated, service_role;

-- Start clean (removes any broader grants added by hand), then grant only what the app needs.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, full_name, avatar_url, main_currency, language, theme) on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- Functions the app calls directly
grant execute on function public.username_available(text) to anon, authenticated;
