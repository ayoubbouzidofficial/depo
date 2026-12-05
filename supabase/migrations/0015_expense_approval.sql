-- =========================================================
-- Depo · Expense approval
--  • Everyone who owes part of a shared expense must ACCEPT their share. Until then it is "pending"
--    and does not count in balances. They can also decline.
--  • Deleting a shared expense that others already accepted needs their approval.
--  • Push notifications for these events (via the "notify" Edge Function).
-- BEFORE running: deploy the "notify" Edge Function (Verify JWT OFF). It uses the same
-- CRON_SECRET / Vault secret "depo_cron_secret" as send-reminders.
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Status of each share. Existing shares count as accepted (nothing changes for old expenses).
alter table public.expense_splits add column if not exists status text not null default 'accepted'
  check (status in ('pending', 'accepted', 'declined'));
alter table public.expense_splits add column if not exists responded_at timestamptz;

-- Deletion requests
alter table public.expenses add column if not exists delete_requested_by uuid references public.profiles(id) on delete set null;
alter table public.expenses add column if not exists delete_requested_at timestamptz;

create table if not exists public.expense_delete_approvals (
  expense_id  uuid not null references public.expenses(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  approved_at timestamptz not null default now(),
  primary key (expense_id, user_id)
);

grant usage on schema public to anon, authenticated, service_role;
revoke all on public.expense_delete_approvals from anon, authenticated;
grant select on public.expense_delete_approvals to authenticated;
grant all on public.expense_delete_approvals to service_role;
alter table public.expense_delete_approvals enable row level security;
drop policy if exists "expense_delete_approvals: people involved can see" on public.expense_delete_approvals;
create policy "expense_delete_approvals: people involved can see"
  on public.expense_delete_approvals for select to authenticated
  using (public.can_see_expense(expense_id));

-- Deleting now always goes through delete_expense() below (it decides: delete now, or ask first)
drop policy if exists "expenses: the person who added or paid can delete" on public.expenses;
revoke delete on public.expenses from authenticated;

-- =========================================================
-- 2. Push notifications from the database
-- =========================================================
-- "Is this person using the app right now?" (then we don't push chat messages to them)
create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  seen_at timestamptz
);
revoke all on public.user_presence from anon, authenticated;
grant select on public.user_presence to authenticated;
grant all on public.user_presence to service_role;
alter table public.user_presence enable row level security;
drop policy if exists "user_presence: owner can read" on public.user_presence;
create policy "user_presence: owner can read"
  on public.user_presence for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.touch_presence(p_active boolean) returns void
language sql security definer set search_path = '' as $$
  insert into public.user_presence (user_id, seen_at)
  values ((select auth.uid()), case when p_active then now() end)
  on conflict (user_id) do update set seen_at = excluded.seen_at;
$$;
revoke execute on function public.touch_presence(boolean) from public, anon;
grant execute on function public.touch_presence(boolean) to authenticated, service_role;

-- Ask the "notify" Edge Function to send a push. Never blocks or breaks the write that triggered it.
create or replace function public.notify_push(p_event text, p_id uuid, p_extra jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url     := 'https://ufftpfpwnxbefcxiyssu.supabase.co/functions/v1/notify',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'depo_cron_secret')
               ),
    body    := jsonb_build_object('event', p_event, 'id', p_id) || coalesce(p_extra, '{}'::jsonb)
  );
exception when others then
  raise warning 'notify_push failed: %', sqlerrm;
end $$;
revoke execute on function public.notify_push(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.notify_push(text, uuid, jsonb) to service_role;

-- =========================================================
-- 3. Create / edit: shares of other people start as "pending"
-- =========================================================
create or replace function public.save_expense(
  p_id uuid, p_group_id uuid, p_paid_by uuid, p_amount numeric, p_currency text,
  p_category text, p_note text, p_spent_at date, p_split_type text, p_splits jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me       uuid := auth.uid();
  v_id       uuid;
  v_total    numeric;
  v_pct      numeric;
  v_people   uuid[];
  v_other    uuid;
  v_existing public.expenses;
  v_old      jsonb := '[]'::jsonb;
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be greater than 0'; end if;
  if p_paid_by is null then raise exception 'Choose who paid'; end if;
  if jsonb_typeof(p_splits) is distinct from 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Choose who shares this expense';
  end if;

  if (select count(*) from jsonb_array_elements(p_splits))
     <> (select count(distinct s->>'user_id') from jsonb_array_elements(p_splits) s) then
    raise exception 'The same person appears twice in the split';
  end if;
  if exists (select 1 from jsonb_array_elements(p_splits) s where (s->>'share')::numeric < 0) then
    raise exception 'Shares cannot be negative';
  end if;
  select coalesce(sum((s->>'share')::numeric), 0), sum((s->>'percent')::numeric)
    into v_total, v_pct
    from jsonb_array_elements(p_splits) s;
  if abs(v_total - p_amount) > 0.01 then raise exception 'Shares must add up to the total'; end if;
  if p_split_type = 'percent' and abs(coalesce(v_pct, 0) - 100) > 0.01 then
    raise exception 'Percentages must add up to 100';
  end if;

  select array_agg(distinct u) into v_people
  from (select (s->>'user_id')::uuid as u from jsonb_array_elements(p_splits) s
        union select p_paid_by) x;

  if p_group_id is not null then
    if not public.is_group_member(p_group_id) then raise exception 'You are not in this group'; end if;
    if exists (
      select 1 from unnest(v_people) u
      where not exists (select 1 from public.group_members gm where gm.group_id = p_group_id and gm.user_id = u)
    ) then
      raise exception 'Everyone in the expense must be a group member';
    end if;
  else
    if not (v_me = any (v_people)) or cardinality(v_people) <> 2 then
      raise exception 'An expense without a group is between you and one friend';
    end if;
    select u into v_other from unnest(v_people) u where u <> v_me;
    if not public.are_friends(v_me, v_other) then raise exception 'You can only share expenses with friends'; end if;
  end if;

  if p_id is null then
    insert into public.expenses (group_id, created_by, paid_by, amount, currency, category, note, spent_at, split_type)
    values (p_group_id, v_me, p_paid_by, p_amount, upper(p_currency), coalesce(p_category, 'other'),
            nullif(btrim(coalesce(p_note, '')), ''), coalesce(p_spent_at, current_date), p_split_type)
    returning id into v_id;
  else
    select * into v_existing from public.expenses where id = p_id;
    if not found then raise exception 'Expense not found'; end if;
    if v_me is distinct from v_existing.created_by and v_me is distinct from v_existing.paid_by then
      raise exception 'Only the person who added or paid this expense can edit it';
    end if;
    if v_existing.group_id is distinct from p_group_id then raise exception 'An expense cannot move to another group'; end if;

    -- Remember who already answered, so an unchanged share keeps its answer
    select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'share', share, 'status', status)), '[]'::jsonb)
      into v_old from public.expense_splits where expense_id = p_id;

    update public.expenses
    set paid_by = p_paid_by, amount = p_amount, currency = upper(p_currency),
        category = coalesce(p_category, 'other'), note = nullif(btrim(coalesce(p_note, '')), ''),
        spent_at = coalesce(p_spent_at, spent_at), split_type = p_split_type, updated_at = now(),
        delete_requested_by = null, delete_requested_at = null
    where id = p_id;
    delete from public.expense_delete_approvals where expense_id = p_id;
    delete from public.expense_splits where expense_id = p_id;
    v_id := p_id;
  end if;

  insert into public.expense_splits (expense_id, user_id, share, percent, status, responded_at)
  select v_id, x.uid, x.share,
         case when p_split_type = 'percent' then x.pct end,
         case
           when x.uid = v_me or x.uid = p_paid_by or x.share = 0 then 'accepted'
           when o.status is not null and (o.share)::numeric = x.share and (o.status) <> 'pending' then o.status
           else 'pending'
         end,
         case when x.uid = v_me or x.uid = p_paid_by or x.share = 0 then now() end
  from (select (s->>'user_id')::uuid as uid, (s->>'share')::numeric as share, (s->>'percent')::numeric as pct
        from jsonb_array_elements(p_splits) s) x
  left join lateral (
    select oj->>'status' as status, oj->>'share' as share
    from jsonb_array_elements(v_old) oj where (oj->>'user_id')::uuid = x.uid
  ) o on true;

  if exists (select 1 from public.expense_splits where expense_id = v_id and status = 'pending') then
    perform public.notify_push('expense_share', v_id);
  end if;
  return v_id;
end $$;

-- Accept or decline my share
create or replace function public.respond_expense_share(p_expense uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.expense_splits
  set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
  where expense_id = p_expense and user_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'Nothing to answer for this expense'; end if;
  update public.expenses set updated_at = now() where id = p_expense; -- wakes up live updates
end $$;

-- =========================================================
-- 4. Deleting a shared expense
-- =========================================================
-- Who must approve when p_requester deletes: people other than the requester who already
-- accepted a share they owe, plus the payer once someone has accepted owing them.
create or replace function public.expense_delete_approvers(p_expense uuid, p_requester uuid)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  with e as (select * from public.expenses where id = p_expense),
  owing as (
    select s.user_id from public.expense_splits s, e
    where s.expense_id = e.id and s.status = 'accepted' and s.share > 0 and s.user_id <> e.paid_by
  )
  select u from (
    select user_id as u from owing
    union
    select e.paid_by from e where exists (select 1 from owing)
  ) x
  where u <> p_requester
    and (auth.role() = 'service_role' or public.can_see_expense(p_expense));
$$;

-- Returns 'deleted' (gone now) or 'requested' (waiting for the others)
create or replace function public.delete_expense(p_expense uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_e  public.expenses;
begin
  select * into v_e from public.expenses where id = p_expense;
  if not found then raise exception 'Expense not found'; end if;
  if v_me is distinct from v_e.created_by and v_me is distinct from v_e.paid_by then
    raise exception 'Only the person who added or paid this expense can delete it';
  end if;

  if not exists (select 1 from public.expense_delete_approvers(p_expense, v_me)) then
    delete from public.expenses where id = p_expense;
    return 'deleted';
  end if;

  update public.expenses set delete_requested_by = v_me, delete_requested_at = now(), updated_at = now() where id = p_expense;
  delete from public.expense_delete_approvals where expense_id = p_expense;
  perform public.notify_push('expense_delete', p_expense);
  return 'requested';
end $$;

-- Approve or refuse a deletion request. Returns 'deleted', 'approved' or 'refused'.
create or replace function public.respond_expense_delete(p_expense uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_e  public.expenses;
begin
  select * into v_e from public.expenses where id = p_expense;
  if not found or v_e.delete_requested_at is null then raise exception 'No deletion request for this expense'; end if;
  if not exists (select 1 from public.expense_delete_approvers(p_expense, v_e.delete_requested_by) u where u = v_me) then
    raise exception 'You do not need to approve this';
  end if;

  if not p_approve then
    update public.expenses set delete_requested_by = null, delete_requested_at = null, updated_at = now() where id = p_expense;
    delete from public.expense_delete_approvals where expense_id = p_expense;
    return 'refused';
  end if;

  insert into public.expense_delete_approvals (expense_id, user_id) values (p_expense, v_me) on conflict do nothing;
  if not exists (
    select 1 from public.expense_delete_approvers(p_expense, v_e.delete_requested_by) u
    where not exists (select 1 from public.expense_delete_approvals a where a.expense_id = p_expense and a.user_id = u)
  ) then
    delete from public.expenses where id = p_expense;
    return 'deleted';
  end if;
  update public.expenses set updated_at = now() where id = p_expense;
  return 'approved';
end $$;

-- Requester can cancel their own request
create or replace function public.cancel_expense_delete(p_expense uuid) returns void
language sql security definer set search_path = '' as $$
  update public.expenses set delete_requested_by = null, delete_requested_at = null, updated_at = now()
  where id = p_expense and delete_requested_by = (select auth.uid());
  delete from public.expense_delete_approvals where expense_id = p_expense
    and not exists (select 1 from public.expenses e where e.id = p_expense and e.delete_requested_at is not null);
$$;

-- =========================================================
-- 5. Balances only count ACCEPTED shares
-- =========================================================
create or replace function public.ledger(p_group uuid default null)
returns table (
  kind text, ref_id uuid, debtor uuid, creditor uuid, amount numeric, currency text,
  group_id uuid, happened_at timestamptz, note text, created_by uuid
)
language sql stable security invoker set search_path = '' as $$
  select * from (
    select 'expense'::text, e.id, s.user_id, e.paid_by, s.share, e.currency,
           e.group_id, e.spent_at::timestamptz, e.note, e.created_by
    from public.expenses e
    join public.expense_splits s on s.expense_id = e.id
    where s.user_id <> e.paid_by and s.share > 0 and s.status = 'accepted'
      and case when p_group is null then (select auth.uid()) in (s.user_id, e.paid_by)
               else e.group_id = p_group end
    union all
    select 'loan', l.id, l.borrower_id, l.lender_id, l.amount, l.currency,
           null, l.created_at, l.note, l.created_by
    from public.loans l
    where p_group is null and (select auth.uid()) in (l.borrower_id, l.lender_id)
    union all
    select 'settlement', st.id, st.to_user, st.from_user, st.amount, st.currency,
           st.group_id, st.created_at, st.note, st.created_by
    from public.settlements st
    where case when p_group is null then (select auth.uid()) in (st.from_user, st.to_user)
               else st.group_id = p_group end
  ) entries
  order by 8 desc;
$$;

create or replace function public.debts_summary_for(p_user uuid)
returns table (other_id uuid, other_name text, currency text, amount numeric)
language sql stable security definer set search_path = '' as $$
  with entries as (
    select s.user_id as debtor, e.paid_by as creditor, s.share as amount, e.currency
    from public.expenses e join public.expense_splits s on s.expense_id = e.id
    where s.user_id <> e.paid_by and s.status = 'accepted' and p_user in (s.user_id, e.paid_by)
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

-- =========================================================
-- 6. Everything waiting for an answer (mine to answer = incoming, others' = outgoing)
-- =========================================================
create or replace function public.my_pending()
returns table (
  kind text, ref_id uuid, incoming boolean, other_id uuid, amount numeric, currency text,
  note text, category text, created_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  -- shares I must accept
  select 'expense_share'::text, e.id, true, e.created_by, s.share, e.currency, e.note, e.category, e.created_at
  from public.expenses e join public.expense_splits s on s.expense_id = e.id
  where s.user_id = (select auth.uid()) and s.status = 'pending'
  union all
  -- shares I am waiting for (expenses I added)
  select 'expense_share', e.id, false, s.user_id, s.share, e.currency, e.note, e.category, e.created_at
  from public.expenses e join public.expense_splits s on s.expense_id = e.id
  where e.created_by = (select auth.uid()) and s.status = 'pending'
  union all
  -- deletions I must approve
  select 'expense_delete', e.id, true, e.delete_requested_by, e.amount, e.currency, e.note, e.category, e.delete_requested_at
  from public.expenses e
  where e.delete_requested_at is not null
    and exists (select 1 from public.expense_delete_approvers(e.id, e.delete_requested_by) u where u = (select auth.uid()))
    and not exists (select 1 from public.expense_delete_approvals a where a.expense_id = e.id and a.user_id = (select auth.uid()))
  union all
  -- deletions I asked for
  select 'expense_delete', e.id, false, null, e.amount, e.currency, e.note, e.category, e.delete_requested_at
  from public.expenses e
  where e.delete_requested_by = (select auth.uid()) and e.delete_requested_at is not null
  order by 9 desc;
$$;

-- Function permissions
revoke execute on function public.save_expense(uuid, uuid, uuid, numeric, text, text, text, date, text, jsonb) from public, anon;
revoke execute on function public.respond_expense_share(uuid, boolean) from public, anon;
revoke execute on function public.expense_delete_approvers(uuid, uuid) from public, anon;
revoke execute on function public.delete_expense(uuid) from public, anon;
revoke execute on function public.respond_expense_delete(uuid, boolean) from public, anon;
revoke execute on function public.cancel_expense_delete(uuid) from public, anon;
revoke execute on function public.ledger(uuid) from public, anon;
revoke execute on function public.my_pending() from public, anon;
revoke execute on function public.debts_summary_for(uuid) from public, anon, authenticated;
grant execute on function public.save_expense(uuid, uuid, uuid, numeric, text, text, text, date, text, jsonb) to authenticated, service_role;
grant execute on function public.respond_expense_share(uuid, boolean) to authenticated, service_role;
grant execute on function public.expense_delete_approvers(uuid, uuid) to authenticated, service_role;
grant execute on function public.delete_expense(uuid) to authenticated, service_role;
grant execute on function public.respond_expense_delete(uuid, boolean) to authenticated, service_role;
grant execute on function public.cancel_expense_delete(uuid) to authenticated, service_role;
grant execute on function public.ledger(uuid) to authenticated, service_role;
grant execute on function public.my_pending() to authenticated, service_role;
grant execute on function public.debts_summary_for(uuid) to service_role;

-- Live updates for share answers
do $$ begin
  alter publication supabase_realtime add table public.expense_splits;
exception when duplicate_object then null; end $$;
