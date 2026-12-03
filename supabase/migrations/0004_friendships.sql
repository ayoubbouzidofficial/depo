-- =========================================================
-- Depo · Phase 3 · Friends
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. One row per pair of users. status: 'pending' (request sent) → 'accepted' (friends).
--    Declining / cancelling / unfriending simply deletes the row.
create table public.friendships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  check (requester_id <> addressee_id)
);

-- Only one row per pair, whichever direction (A→B and B→A count as the same pair)
create unique index friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);

-- Stamp accepted_at when a request is accepted
create function public.friendships_set_accepted_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'accepted' and old.status = 'pending' then
    new.accepted_at = now();
  end if;
  return new;
end $$;

create trigger friendships_accepted_at
  before update on public.friendships
  for each row execute function public.friendships_set_accepted_at();

-- 2. Table privileges (what each role may do; RLS below decides which rows)
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.friendships from anon, authenticated;
grant select, delete on public.friendships to authenticated;
grant insert (requester_id, addressee_id) on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant all on public.friendships to service_role;

-- 3. Row Level Security
alter table public.friendships enable row level security;

create policy "friendships: see your own"
  on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy "friendships: send a request as yourself"
  on public.friendships for insert to authenticated
  with check (requester_id = (select auth.uid()) and status = 'pending');

create policy "friendships: only the receiver can accept"
  on public.friendships for update to authenticated
  using (addressee_id = (select auth.uid()) and status = 'pending')
  with check (addressee_id = (select auth.uid()) and status = 'accepted');

create policy "friendships: either side can decline, cancel or unfriend"
  on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- 4. Helper for later phases (chat, expenses): are two users friends?
create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and least(requester_id, addressee_id) = least(a, b)
      and greatest(requester_id, addressee_id) = greatest(a, b)
  );
$$;

revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated, service_role;

-- 5. Live updates: the app is notified instantly when a request arrives or is accepted
alter publication supabase_realtime add table public.friendships;
