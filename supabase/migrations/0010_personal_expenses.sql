-- =========================================================
-- Depo · Phase 9 · Personal expenses (just for me, never shared)
-- Paste into Supabase → SQL Editor → Run.
-- =========================================================

-- 1. Table
create table public.personal_expenses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  amount     numeric(14, 2) not null check (amount > 0),
  currency   text not null check (currency ~ '^[A-Z]{3}$'),
  category   text not null default 'other' check (category in
               ('food','groceries','transport','housing','bills','shopping','entertainment','travel','health','other')),
  note       text check (char_length(note) <= 200),
  spent_at   date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index personal_expenses_user_day_idx on public.personal_expenses (user_id, spent_at desc);

create trigger personal_expenses_set_updated_at
  before update on public.personal_expenses
  for each row execute function public.set_updated_at();

-- 2. Table privileges (RLS below makes sure it's only ever your own rows)
grant usage on schema public to anon, authenticated, service_role;
revoke all on public.personal_expenses from anon, authenticated;
grant select, delete on public.personal_expenses to authenticated;
grant insert (amount, currency, category, note, spent_at) on public.personal_expenses to authenticated;
grant update (amount, currency, category, note, spent_at) on public.personal_expenses to authenticated;
grant all on public.personal_expenses to service_role;

-- 3. Row Level Security: owner only, for everything
alter table public.personal_expenses enable row level security;

create policy "personal_expenses: owner can read"
  on public.personal_expenses for select to authenticated
  using (user_id = (select auth.uid()));

create policy "personal_expenses: owner can add"
  on public.personal_expenses for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "personal_expenses: owner can edit"
  on public.personal_expenses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "personal_expenses: owner can delete"
  on public.personal_expenses for delete to authenticated
  using (user_id = (select auth.uid()));
