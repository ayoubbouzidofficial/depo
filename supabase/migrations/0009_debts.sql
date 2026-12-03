-- =========================================================
-- Depo · Phase 8 · Loans ("I lent / I borrowed"), settle-ups, and the balance ledger
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Tables
-- A loan between two friends: borrower owes lender.
create table public.loans (
  id          uuid primary key default gen_random_uuid(),
  lender_id   uuid not null references public.profiles(id) on delete cascade,
  borrower_id uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(14, 2) not null check (amount > 0),
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  note        text check (char_length(note) <= 200),
  created_by  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  check (lender_id <> borrower_id)
);
create index loans_lender_idx on public.loans (lender_id);
create index loans_borrower_idx on public.loans (borrower_id);

-- A payment made outside the app (cash, bank transfer...) that pays back a debt.
-- from_user paid to_user. group_id set = settles a group balance.
create table public.settlements (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null references public.profiles(id) on delete cascade,
  to_user    uuid not null references public.profiles(id) on delete cascade,
  group_id   uuid references public.groups(id) on delete cascade,
  amount     numeric(14, 2) not null check (amount > 0),
  currency   text not null check (currency ~ '^[A-Z]{3}$'),
  note       text check (char_length(note) <= 200),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index settlements_from_idx on public.settlements (from_user);
create index settlements_to_idx on public.settlements (to_user);
create index settlements_group_idx on public.settlements (group_id);

-- 2. Table privileges (RLS below decides which rows)
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.loans from anon, authenticated;
grant select, delete on public.loans to authenticated;
grant insert (lender_id, borrower_id, amount, currency, note, created_by) on public.loans to authenticated;
grant all on public.loans to service_role;

revoke all on public.settlements from anon, authenticated;
grant select, delete on public.settlements to authenticated;
grant insert (from_user, to_user, group_id, amount, currency, note, created_by) on public.settlements to authenticated;
grant all on public.settlements to service_role;

-- 3. Row Level Security
alter table public.loans enable row level security;
alter table public.settlements enable row level security;

create policy "loans: the two people can see"
  on public.loans for select to authenticated
  using ((select auth.uid()) in (lender_id, borrower_id));

create policy "loans: add as yourself, only with a friend"
  on public.loans for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select auth.uid()) in (lender_id, borrower_id)
    and public.are_friends(lender_id, borrower_id)
  );

create policy "loans: the person who added it can delete"
  on public.loans for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "settlements: the two people (and group members) can see"
  on public.settlements for select to authenticated
  using (
    (select auth.uid()) in (from_user, to_user)
    or (group_id is not null and public.is_group_member(group_id))
  );

-- You must be one of the two people. Group settle-up: both are members of that group.
-- Without a group: you must be friends (so nobody can invent a debt with a stranger).
create policy "settlements: record a payment you made or received"
  on public.settlements for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (select auth.uid()) in (from_user, to_user)
    and (
      (group_id is not null
        and exists (select 1 from public.group_members m where m.group_id = settlements.group_id and m.user_id = from_user)
        and exists (select 1 from public.group_members m where m.group_id = settlements.group_id and m.user_id = to_user))
      or (group_id is null and public.are_friends(from_user, to_user))
    )
  );

create policy "settlements: the person who added it can delete"
  on public.settlements for delete to authenticated
  using (created_by = (select auth.uid()));

-- 4. The ledger: every "X owes Y" entry, from expenses, loans and settlements.
--    p_group = null → everything involving me. p_group set → everything in that group.
--    security invoker: the rules above still apply, so you only get rows you may see.
--    A settlement "A paid B" is returned as "B owes A", which cancels A's debt.
create function public.ledger(p_group uuid default null)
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
    where s.user_id <> e.paid_by and s.share > 0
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

revoke execute on function public.ledger(uuid) from public, anon;
grant execute on function public.ledger(uuid) to authenticated, service_role;

-- 5. Live updates
alter publication supabase_realtime add table public.loans;
alter publication supabase_realtime add table public.settlements;
