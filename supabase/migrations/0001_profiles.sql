-- =========================================================
-- Depo · Phase 1 · Profiles + avatar storage
-- Paste this whole file into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Profiles: one row per user, created automatically at sign-up
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  full_name     text not null default '' check (char_length(full_name) <= 60),
  avatar_url    text,
  main_currency text not null default 'DZD' check (main_currency ~ '^[A-Z]{3}$'),
  language      text not null default 'en' check (language in ('en','fr','ar','es','it')),
  theme         text not null default 'system' check (theme in ('light','dark','system')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 2. Table privileges. Newer Supabase projects grant nothing by default, so we say exactly
--    what each role may do. RLS (below) then decides WHICH rows.
--    Users may update only their own editable columns (not id / created_at).
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, full_name, avatar_url, main_currency, language, theme) on public.profiles to authenticated;
grant all on public.profiles to service_role;

--    Row Level Security: logged-in users can see profiles (needed to find friends),
--    but only you can edit yours. Nobody can insert/delete from the app directly.
alter table public.profiles enable row level security;

create policy "profiles: logged-in users can read"
  on public.profiles for select to authenticated
  using (true);

create policy "profiles: users update their own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 3. Keep updated_at fresh
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 4. Create the profile when someone signs up (uses the username/name sent by the app)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, full_name)
  values (
    new.id,
    coalesce(lower(new.raw_user_meta_data->>'username'),
             'user_' || substr(replace(new.id::text, '-', ''), 1, 8)),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Let the sign-up form check if a username is free (returns only true/false)
create function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(p_username));
$$;

grant execute on function public.username_available(text) to anon, authenticated;

-- 6. Avatar storage: public to view, but you can only write inside your own folder "<your-id>/"
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: upload to own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: replace own files"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: delete own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
