-- =========================================================
-- Depo · Phase 7 · Expenses and how they are split
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Tables
create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid references public.groups(id) on delete cascade, -- null = expense with one friend
  created_by  uuid references public.profiles(id) on delete set null,
  paid_by     uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(14, 2) not null check (amount > 0),
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  category    text not null default 'other' check (category in
                ('food','groceries','transport','housing','bills','shopping','entertainment','travel','health','other')),
  note        text check (char_length(note) <= 200),
  spent_at    date not null default current_date,
  split_type  text not null check (split_type in ('equal', 'percent', 'exact')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index expenses_group_idx on public.expenses (group_id, spent_at desc);
create index expenses_paid_by_idx on public.expenses (paid_by);

-- Who owes what for each expense (share is in the expense's currency)
create table public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  share      numeric(14, 2) not null check (share >= 0),
  percent    numeric(6, 2) check (percent between 0 and 100), -- only for split_type = 'percent'
  primary key (expense_id, user_id)
);
create index expense_splits_user_idx on public.expense_splits (user_id);

-- 2. Helper for the security rules: can I see this expense?
--    Group expense → I'm in the group. Friend expense → I paid, added it, or have a share.
create function public.can_see_expense(p_expense uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense
      and (
        (e.group_id is not null and public.is_group_member(e.group_id))
        or (e.group_id is null and (
              e.paid_by = (select auth.uid())
              or e.created_by = (select auth.uid())
              or exists (select 1 from public.expense_splits s
                         where s.expense_id = e.id and s.user_id = (select auth.uid()))
        ))
      )
  );
$$;

-- 3. Table privileges: reading + deleting directly; creating/editing only via save_expense() below
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.expenses from anon, authenticated;
grant select, delete on public.expenses to authenticated;
grant all on public.expenses to service_role;

revoke all on public.expense_splits from anon, authenticated;
grant select on public.expense_splits to authenticated;
grant all on public.expense_splits to service_role;

-- 4. Row Level Security
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

create policy "expenses: people involved can see"
  on public.expenses for select to authenticated
  using (public.can_see_expense(id));

create policy "expenses: the person who added or paid can delete"
  on public.expenses for delete to authenticated
  using ((select auth.uid()) in (created_by, paid_by));

create policy "expense_splits: people involved can see"
  on public.expense_splits for select to authenticated
  using (public.can_see_expense(expense_id));

-- 5. Create or edit an expense with its split, checking everything on the server.
--    p_splits = [{ "user_id": "...", "share": 12.50, "percent": 25 }, ...]
create function public.save_expense(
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
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be greater than 0'; end if;
  if p_paid_by is null then raise exception 'Choose who paid'; end if;
  if jsonb_typeof(p_splits) is distinct from 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Choose who shares this expense';
  end if;

  -- Shares: no duplicates, none negative, sum = total (and % sum = 100 for percent splits)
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

  -- Everyone involved = people in the split + the payer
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

    update public.expenses
    set paid_by = p_paid_by, amount = p_amount, currency = upper(p_currency),
        category = coalesce(p_category, 'other'), note = nullif(btrim(coalesce(p_note, '')), ''),
        spent_at = coalesce(p_spent_at, spent_at), split_type = p_split_type, updated_at = now()
    where id = p_id;
    delete from public.expense_splits where expense_id = p_id;
    v_id := p_id;
  end if;

  insert into public.expense_splits (expense_id, user_id, share, percent)
  select v_id, (s->>'user_id')::uuid, (s->>'share')::numeric,
         case when p_split_type = 'percent' then (s->>'percent')::numeric end
  from jsonb_array_elements(p_splits) s;

  return v_id;
end $$;

-- Function permissions: logged-in users only
revoke execute on function public.can_see_expense(uuid) from public, anon;
revoke execute on function public.save_expense(uuid, uuid, uuid, numeric, text, text, text, date, text, jsonb) from public, anon;
grant execute on function public.can_see_expense(uuid) to authenticated, service_role;
grant execute on function public.save_expense(uuid, uuid, uuid, numeric, text, text, text, date, text, jsonb) to authenticated, service_role;

-- 6. Live updates: expenses appear for everyone involved without reloading
alter publication supabase_realtime add table public.expenses;
