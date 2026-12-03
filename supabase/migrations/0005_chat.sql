-- =========================================================
-- Depo · Phase 4 · Chat (1-to-1 now; group chats are created by groups in Phase 5)
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Tables
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  type            text not null check (type in ('direct', 'group')),
  group_id        uuid,            -- linked to groups in Phase 5
  direct_key      text unique,     -- "<smaller id>:<bigger id>" so two friends share ONE direct chat
  created_at      timestamptz not null default now(),
  last_message_at timestamptz,
  check ((type = 'direct') = (direct_key is not null))
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_participants_user_idx on public.conversation_participants (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

-- 2. Helper used by the security rules: am I in this conversation?
--    (security definer avoids rules that check themselves in a loop)
create function public.is_conversation_participant(p_conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = p_conversation and user_id = (select auth.uid())
  );
$$;

-- 3. Table privileges (RLS below decides which rows)
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.conversations from anon, authenticated;
grant select on public.conversations to authenticated;
grant all on public.conversations to service_role;

revoke all on public.conversation_participants from anon, authenticated;
grant select on public.conversation_participants to authenticated;
grant update (last_read_at) on public.conversation_participants to authenticated;
grant all on public.conversation_participants to service_role;

revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, body) on public.messages to authenticated;
grant all on public.messages to service_role;

-- 4. Row Level Security
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

create policy "conversations: members can see"
  on public.conversations for select to authenticated
  using (public.is_conversation_participant(id));

create policy "participants: members can see who is in the chat"
  on public.conversation_participants for select to authenticated
  using (public.is_conversation_participant(conversation_id));

create policy "participants: update your own read marker"
  on public.conversation_participants for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "messages: members can read"
  on public.messages for select to authenticated
  using (public.is_conversation_participant(conversation_id));

create policy "messages: members can send as themselves"
  on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_conversation_participant(conversation_id));

-- 5. Keep conversations.last_message_at up to date (for sorting the chat list)
create function public.messages_bump_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;

create trigger messages_bump_conversation
  after insert on public.messages
  for each row execute function public.messages_bump_conversation();

-- 6. Open (or create) the 1-to-1 chat with a friend. Only works between friends.
create function public.get_or_create_direct_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me  uuid := auth.uid();
  v_key text;
  v_id  uuid;
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  if p_other = v_me then raise exception 'You cannot chat with yourself'; end if;
  if not public.are_friends(v_me, p_other) then raise exception 'You can only chat with friends'; end if;

  v_key := least(v_me, p_other)::text || ':' || greatest(v_me, p_other)::text;
  select id into v_id from public.conversations where direct_key = v_key;
  if v_id is not null then return v_id; end if;

  insert into public.conversations (type, direct_key) values ('direct', v_key)
  on conflict (direct_key) do nothing
  returning id into v_id;

  if v_id is null then -- created at the same moment by the friend
    select id into v_id from public.conversations where direct_key = v_key;
    return v_id;
  end if;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_id, v_me), (v_id, p_other);
  return v_id;
end $$;

-- 7. Mark a conversation as read (uses the server clock)
create function public.mark_conversation_read(p_conversation uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.conversation_participants
  set last_read_at = now()
  where conversation_id = p_conversation and user_id = (select auth.uid());
$$;

-- 8. Chat list: my conversations with last message, unread count and the other person (1-to-1)
create function public.list_conversations()
returns table (
  id uuid, type text, group_id uuid, last_message_at timestamptz,
  last_body text, last_sender_id uuid, unread int,
  other_id uuid, other_username text, other_full_name text, other_avatar_url text
)
language sql stable security invoker set search_path = '' as $$
  select
    c.id, c.type, c.group_id, c.last_message_at,
    lm.body, lm.sender_id,
    (select count(*)::int from public.messages m
      where m.conversation_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
    op.id, op.username, op.full_name, op.avatar_url
  from public.conversations c
  join public.conversation_participants me
    on me.conversation_id = c.id and me.user_id = (select auth.uid())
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
revoke execute on function public.is_conversation_participant(uuid) from public, anon;
revoke execute on function public.get_or_create_direct_conversation(uuid) from public, anon;
revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.list_conversations() from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated, service_role;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated, service_role;
grant execute on function public.mark_conversation_read(uuid) to authenticated, service_role;
grant execute on function public.list_conversations() to authenticated, service_role;

-- 9. Live updates: new messages arrive instantly
alter publication supabase_realtime add table public.messages;
