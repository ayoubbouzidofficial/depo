-- =========================================================
-- Depo · Chat upgrades: delete for everyone, emoji reactions, clear chat, delete chat (for me)
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Soft delete: a deleted message keeps its place but loses its text
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check (deleted_at is not null or char_length(btrim(body)) between 1 and 4000);

-- Only the sender may delete, checked on the server (no direct UPDATE grant on messages)
create or replace function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages
  set deleted_at = now(), body = ''
  where id = p_message and sender_id = (select auth.uid()) and deleted_at is null;
  if not found then raise exception 'You can only delete your own messages'; end if;
  delete from public.message_reactions where message_id = p_message;
end $$;

-- 2. Emoji reactions
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists message_reactions_message_idx on public.message_reactions (message_id);

create or replace function public.can_see_message(p_message uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.messages m
    join public.conversation_participants cp on cp.conversation_id = m.conversation_id
    where m.id = p_message and cp.user_id = (select auth.uid())
  );
$$;

grant usage on schema public to anon, authenticated, service_role;
revoke all on public.message_reactions from anon, authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id, user_id, emoji) on public.message_reactions to authenticated;
grant all on public.message_reactions to service_role;

alter table public.message_reactions enable row level security;

drop policy if exists "message_reactions: chat members can see" on public.message_reactions;
create policy "message_reactions: chat members can see"
  on public.message_reactions for select to authenticated
  using (public.can_see_message(message_id));

drop policy if exists "message_reactions: react as yourself" on public.message_reactions;
create policy "message_reactions: react as yourself"
  on public.message_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.can_see_message(message_id)
    and not exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is not null)
  );

drop policy if exists "message_reactions: remove your own" on public.message_reactions;
create policy "message_reactions: remove your own"
  on public.message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- 3. Clear chat / delete chat — only for me
alter table public.conversation_participants add column if not exists cleared_at timestamptz;
alter table public.conversation_participants add column if not exists hidden_at timestamptz;
grant update (last_read_at, cleared_at, hidden_at) on public.conversation_participants to authenticated;

-- Hide everything before cleared_at (for me only). Other people still see their history.
drop policy if exists "messages: members can read" on public.messages;
create policy "messages: members can read"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = (select auth.uid())
        and (cp.cleared_at is null or messages.created_at > cp.cleared_at)
    )
  );

create or replace function public.clear_conversation(p_conversation uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.conversation_participants
  set cleared_at = now(), last_read_at = now()
  where conversation_id = p_conversation and user_id = (select auth.uid());
$$;

-- "Delete chat": clears it and hides it from my list until a new message arrives
create or replace function public.hide_conversation(p_conversation uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.conversation_participants
  set cleared_at = now(), hidden_at = now(), last_read_at = now()
  where conversation_id = p_conversation and user_id = (select auth.uid());
$$;

-- Chat list: skip hidden chats with nothing new, ignore cleared/deleted messages
drop function if exists public.list_conversations();
create function public.list_conversations()
returns table (
  id uuid, type text, group_id uuid, group_name text, last_message_at timestamptz,
  last_body text, last_sender_id uuid, last_deleted boolean, unread int,
  other_id uuid, other_username text, other_full_name text, other_avatar_url text
)
language sql stable security invoker set search_path = '' as $$
  select
    c.id, c.type, c.group_id, g.name, lm.created_at,
    lm.body, lm.sender_id, lm.deleted_at is not null,
    (select count(*)::int from public.messages m
      where m.conversation_id = c.id and m.sender_id <> me.user_id and m.deleted_at is null
        and m.created_at > greatest(me.last_read_at, coalesce(me.cleared_at, me.last_read_at))),
    op.id, op.username, op.full_name, op.avatar_url
  from public.conversations c
  join public.conversation_participants me
    on me.conversation_id = c.id and me.user_id = (select auth.uid())
  left join public.groups g on g.id = c.group_id
  left join lateral (
    select m.body, m.sender_id, m.created_at, m.deleted_at from public.messages m
    where m.conversation_id = c.id and (me.cleared_at is null or m.created_at > me.cleared_at)
    order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.username, p.full_name, p.avatar_url
    from public.conversation_participants cp join public.profiles p on p.id = cp.user_id
    where cp.conversation_id = c.id and cp.user_id <> me.user_id and c.type = 'direct'
    limit 1
  ) op on true
  where me.hidden_at is null or c.last_message_at > me.hidden_at
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

-- A new message un-hides the chat for everyone who had deleted it
create or replace function public.messages_unhide_conversation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_participants set hidden_at = null
  where conversation_id = new.conversation_id and hidden_at is not null;
  return new;
end $$;
drop trigger if exists messages_unhide_conversation on public.messages;
create trigger messages_unhide_conversation
  after insert on public.messages
  for each row execute function public.messages_unhide_conversation();

-- Function permissions: logged-in users only
revoke execute on function public.delete_message(uuid) from public, anon;
revoke execute on function public.can_see_message(uuid) from public, anon;
revoke execute on function public.clear_conversation(uuid) from public, anon;
revoke execute on function public.hide_conversation(uuid) from public, anon;
revoke execute on function public.list_conversations() from public, anon;
revoke execute on function public.messages_unhide_conversation() from public, anon, authenticated;
grant execute on function public.delete_message(uuid) to authenticated, service_role;
grant execute on function public.can_see_message(uuid) to authenticated, service_role;
grant execute on function public.clear_conversation(uuid) to authenticated, service_role;
grant execute on function public.hide_conversation(uuid) to authenticated, service_role;
grant execute on function public.list_conversations() to authenticated, service_role;

-- 4. Live updates: reactions, and message edits (deleted for everyone)
do $$ begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null; end $$;
alter table public.message_reactions replica identity full;
