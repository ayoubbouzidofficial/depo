-- =========================================================
-- Depo · Login with username or email: rate limiting table for the "login" Edge Function
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- One row per login attempt that went through the Edge Function.
-- Only the server (service role) can read or write it: no app user ever sees it.
create table if not exists public.login_attempts (
  id         bigint generated always as identity primary key,
  ip         text not null,
  identifier text not null,       -- the lower-cased username typed (never an email address)
  success    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_ip_idx on public.login_attempts (ip, created_at desc);
create index if not exists login_attempts_identifier_idx on public.login_attempts (identifier, created_at desc);

grant usage on schema public to anon, authenticated, service_role;
revoke all on public.login_attempts from anon, authenticated;
grant all on public.login_attempts to service_role;

-- RLS on with NO policies = no access for anon/authenticated even if a grant slips in later
alter table public.login_attempts enable row level security;

-- Resolve a username to the account's email. Server only (never callable from the app).
create or replace function public.email_for_username(p_username text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email::text
  from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(btrim(p_username));
$$;
revoke execute on function public.email_for_username(text) from public, anon, authenticated;
grant execute on function public.email_for_username(text) to service_role;

-- Housekeeping: forget attempts older than a day
create or replace function public.prune_login_attempts() returns void
language sql security definer set search_path = '' as $$
  delete from public.login_attempts where created_at < now() - interval '1 day';
$$;
revoke execute on function public.prune_login_attempts() from public, anon, authenticated;
grant execute on function public.prune_login_attempts() to service_role;
