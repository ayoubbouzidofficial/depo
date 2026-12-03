-- =========================================================
-- Depo · Phase 5 · Groups (each group has its own group chat)
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Tables
create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  currency   text not null default 'DZD' check (currency ~ '^[A-Z]{3}$'), -- default for new expenses (Phase 7)
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id  uuid not null references public.groups(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  role      text not null default 'member' check (role in ('admin', 'member')),
  added_by  uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

-- Link group chats to their group (deleting a group deletes its chat)
alter table public.conversations
  add constraint conversations_group_fk foreign key (group_id) references public.groups(id) on delete cascade,
  add constraint conversations_group_type check ((type = 'group') = (group_id is not null));
create unique index conversations_group_unique on public.conversations (group_id) where group_id is not null;

-- 2. Helpers for the security rules
create function public.is_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = p_group and user_id = (select auth.uid()));
$$;

create function public.is_group_admin(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = (select auth.uid()) and role = 'admin'
  );
$$;

-- 3. Table privileges. Creating groups and adding/removing members goes through
--    the functions below (they check friendships), so users get no direct insert.
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.groups from anon, authenticated;
grant select, delete on public.groups to authenticated;
grant update (name, currency) on public.groups to authenticated;
grant all on public.groups to service_role;

revoke all on public.group_members from anon, authenticated;
grant select on public.group_members to authenticated;
grant all on public.group_members to service_role;

-- 4. Row Level Security
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

create policy "groups: members can see"
  on public.groups for select to authenticated
  using (public.is_group_member(id));

create policy "groups: admins can rename"
  on public.groups for update to authenticated
  using (public.is_group_admin(id))
  with check (public.is_group_admin(id));

create policy "groups: admins can delete"
  on public.groups for delete to authenticated
  using (public.is_group_admin(id));

create policy "group_members: members can see each other"
  on public.group_members for select to authenticated
  using (public.is_group_member(group_id));

-- 5. Keep the group chat's participants = the group's members.
--    When the last admin leaves, the longest-standing member becomes admin.
--    When the last member leaves, the group is deleted.
create function public.group_members_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.conversation_participants (conversation_id, user_id)
    select c.id, new.user_id from public.conversations c where c.group_id = new.group_id
    on conflict do nothing;
    return new;
  end if;

  -- DELETE
  delete from public.conversation_participants cp
  using public.conversations c
  where c.id = cp.conversation_id and c.group_id = old.group_id and cp.user_id = old.user_id;

  if exists (select 1 from public.groups where id = old.group_id) then
    if not exists (select 1 from public.group_members where group_id = old.group_id) then
      delete from public.groups where id = old.group_id;
    elsif not exists (select 1 from public.group_members where group_id = old.group_id and role = 'admin') then
      update public.group_members set role = 'admin'
      where (group_id, user_id) = (
        select group_id, user_id from public.group_members
        where group_id = old.group_id order by joined_at limit 1
      );
    end if;
  end if;
  return old;
end $$;

create trigger group_members_after_change
  after insert or delete on public.group_members
  for each row execute function public.group_members_after_change();

-- 6. Create a group with some of your friends (you become admin; the group chat is created too)
create function public.create_group(p_name text, p_currency text, p_member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  if exists (
    select 1 from unnest(coalesce(p_member_ids, '{}')) m
    where m <> v_me and not public.are_friends(v_me, m)
  ) then
    raise exception 'You can only add friends to a group';
  end if;

  insert into public.groups (name, currency, created_by)
  values (btrim(p_name), upper(coalesce(nullif(p_currency, ''), 'DZD')), v_me)
  returning id into v_id;

  insert into public.conversations (type, group_id) values ('group', v_id);

  insert into public.group_members (group_id, user_id, role, added_by) values (v_id, v_me, 'admin', v_me);
  insert into public.group_members (group_id, user_id, added_by)
  select distinct v_id, m, v_me from unnest(coalesce(p_member_ids, '{}')) m where m <> v_me
  on conflict do nothing;

  return v_id;
end $$;

-- 7. Any member can add their own friends to the group
create function public.add_group_members(p_group uuid, p_member_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
begin
  if not public.is_group_member(p_group) then raise exception 'You are not in this group'; end if;
  if exists (
    select 1 from unnest(coalesce(p_member_ids, '{}')) m
    where m <> v_me and not public.are_friends(v_me, m)
  ) then
    raise exception 'You can only add your friends';
  end if;

  insert into public.group_members (group_id, user_id, added_by)
  select distinct p_group, m, v_me from unnest(coalesce(p_member_ids, '{}')) m
  on conflict do nothing;
end $$;

-- 8. Leave a group (yourself) or remove someone (admins only)
create function public.remove_group_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user <> auth.uid() and not public.is_group_admin(p_group) then
    raise exception 'Only admins can remove members';
  end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
end $$;

-- 9. Chat list now also returns the group name (return type changes, so drop + recreate)
drop function public.list_conversations();

create function public.list_conversations()
returns table (
  id uuid, type text, group_id uuid, group_name text, last_message_at timestamptz,
  last_body text, last_sender_id uuid, unread int,
  other_id uuid, other_username text, other_full_name text, other_avatar_url text
)
language sql stable security invoker set search_path = '' as $$
  select
    c.id, c.type, c.group_id, g.name, c.last_message_at,
    lm.body, lm.sender_id,
    (select count(*)::int from public.messages m
      where m.conversation_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
    op.id, op.username, op.full_name, op.avatar_url
  from public.conversations c
  join public.conversation_participants me
    on me.conversation_id = c.id and me.user_id = (select auth.uid())
  left join public.groups g on g.id = c.group_id
  left join lateral (
    select m.body, m.sender_id from public.messages m
    where m.conversation_id = c.id order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.username, p.full_name, p.avatar_url
    from public.conversation_participants cp join public.profiles p on p.id = cp.user_id
    where cp.conversation_id = c.id and cp.user_id <> me.user_id and c.type = 'direct'
    limit 1
  ) op on true
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;

-- Function permissions: logged-in users only
revoke execute on function public.is_group_member(uuid) from public, anon;
revoke execute on function public.is_group_admin(uuid) from public, anon;
revoke execute on function public.create_group(text, text, uuid[]) from public, anon;
revoke execute on function public.add_group_members(uuid, uuid[]) from public, anon;
revoke execute on function public.remove_group_member(uuid, uuid) from public, anon;
revoke execute on function public.list_conversations() from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated, service_role;
grant execute on function public.is_group_admin(uuid) to authenticated, service_role;
grant execute on function public.create_group(text, text, uuid[]) to authenticated, service_role;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated, service_role;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.list_conversations() to authenticated, service_role;

-- 10. Live updates: you see a group appear as soon as someone adds you
alter publication supabase_realtime add table public.group_members;
