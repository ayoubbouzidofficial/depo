-- =========================================================
-- Depo · Settle-up confirmation
--  "A paid B" recorded by A → awaiting B's confirmation; it doesn't count until B confirms.
--  "A paid me" recorded by B (the person who received the money) counts at once.
-- Run AFTER 0015 (uses notify_push and my_pending from it).
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Status. Existing payments stay confirmed.
alter table public.settlements add column if not exists status text not null default 'confirmed'
  check (status in ('pending', 'confirmed', 'rejected'));
alter table public.settlements add column if not exists responded_at timestamptz;

-- The app can't choose the status: the server sets it
create or replace function public.settlements_set_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by = new.from_user then
    new.status := 'pending';
    new.responded_at := null;
  else
    new.status := 'confirmed';
    new.responded_at := now();
  end if;
  return new;
end $$;
drop trigger if exists settlements_set_status on public.settlements;
create trigger settlements_set_status
  before insert on public.settlements
  for each row execute function public.settlements_set_status();

-- Push "A says they paid you … — confirm?"
create or replace function public.settlements_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' then perform public.notify_push('settlement', new.id); end if;
  return new;
end $$;
drop trigger if exists settlements_notify on public.settlements;
create trigger settlements_notify
  after insert on public.settlements
  for each row execute function public.settlements_notify();

revoke execute on function public.settlements_set_status() from public, anon, authenticated;
revoke execute on function public.settlements_notify() from public, anon, authenticated;

-- 2. The receiver confirms ("Confirm") or rejects ("Not received")
create or replace function public.respond_settlement(p_settlement uuid, p_confirm boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.settlements
  set status = case when p_confirm then 'confirmed' else 'rejected' end, responded_at = now()
  where id = p_settlement and status = 'pending' and to_user = (select auth.uid()) and created_by <> to_user;
  if not found then raise exception 'Nothing to confirm for this payment'; end if;
end $$;
revoke execute on function public.respond_settlement(uuid, boolean) from public, anon;
grant execute on function public.respond_settlement(uuid, boolean) to authenticated, service_role;

-- Table privileges unchanged (insert columns don't include status; RLS from 0009 still applies)
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.settlements from anon, authenticated;
grant select, delete on public.settlements to authenticated;
grant insert (from_user, to_user, group_id, amount, currency, note, created_by) on public.settlements to authenticated;
grant all on public.settlements to service_role;
alter table public.settlements enable row level security;

-- 3. Balances: only CONFIRMED payments count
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
    where st.status = 'confirmed'
      and case when p_group is null then (select auth.uid()) in (st.from_user, st.to_user)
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
    from public.settlements st where st.status = 'confirmed' and p_user in (st.from_user, st.to_user)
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

-- 4. Pending list now includes payments
create or replace function public.my_pending()
returns table (
  kind text, ref_id uuid, incoming boolean, other_id uuid, amount numeric, currency text,
  note text, category text, created_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select 'expense_share'::text, e.id, true, e.created_by, s.share, e.currency, e.note, e.category, e.created_at
  from public.expenses e join public.expense_splits s on s.expense_id = e.id
  where s.user_id = (select auth.uid()) and s.status = 'pending'
  union all
  select 'expense_share', e.id, false, s.user_id, s.share, e.currency, e.note, e.category, e.created_at
  from public.expenses e join public.expense_splits s on s.expense_id = e.id
  where e.created_by = (select auth.uid()) and s.status = 'pending'
  union all
  select 'expense_delete', e.id, true, e.delete_requested_by, e.amount, e.currency, e.note, e.category, e.delete_requested_at
  from public.expenses e
  where e.delete_requested_at is not null
    and exists (select 1 from public.expense_delete_approvers(e.id, e.delete_requested_by) u where u = (select auth.uid()))
    and not exists (select 1 from public.expense_delete_approvals a where a.expense_id = e.id and a.user_id = (select auth.uid()))
  union all
  select 'expense_delete', e.id, false, null, e.amount, e.currency, e.note, e.category, e.delete_requested_at
  from public.expenses e
  where e.delete_requested_by = (select auth.uid()) and e.delete_requested_at is not null
  union all
  -- payments I must confirm
  select 'settlement', st.id, true, st.from_user, st.amount, st.currency, st.note, null, st.created_at
  from public.settlements st
  where st.status = 'pending' and st.to_user = (select auth.uid())
  union all
  -- payments I recorded, waiting for the other person
  select 'settlement', st.id, false, st.to_user, st.amount, st.currency, st.note, null, st.created_at
  from public.settlements st
  where st.status = 'pending' and st.from_user = (select auth.uid())
  order by 9 desc;
$$;

revoke execute on function public.ledger(uuid) from public, anon;
revoke execute on function public.my_pending() from public, anon;
revoke execute on function public.debts_summary_for(uuid) from public, anon, authenticated;
grant execute on function public.ledger(uuid) to authenticated, service_role;
grant execute on function public.my_pending() to authenticated, service_role;
grant execute on function public.debts_summary_for(uuid) to service_role;
