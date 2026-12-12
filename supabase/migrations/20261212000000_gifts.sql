-- Lista de regalos: módulo independiente, sin relación con cuentas ni movimientos.
-- Cada persona ve solo su propia lista, para no arruinar sorpresas.
create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person text not null check (length(btrim(person)) > 0),
  gift text,
  amount numeric check (amount >= 0),
  bought boolean not null default false,
  created_at timestamptz not null default now(),
  check (not bought or amount is not null)
);

create table public.gift_budgets (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  amount numeric not null default 0 check (amount >= 0)
);

create index gifts_user_idx on public.gifts (user_id);

alter table public.gifts enable row level security;
alter table public.gift_budgets enable row level security;

create policy "Own gifts" on public.gifts for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_household_member()))
  with check (user_id = (select auth.uid()) and (select public.is_household_member()));
create policy "Own gift budget" on public.gift_budgets for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_household_member()))
  with check (user_id = (select auth.uid()) and (select public.is_household_member()));

revoke all on public.gifts, public.gift_budgets from anon;
