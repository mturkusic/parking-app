-- ParkON / Faza 1: zaposlenici, prava pristupa, proizvodi i karte,
-- blagajničke smjene, transakcije i audit evidencija.
-- Pokrenuti JEDNOM, nakon postojeće 001_init.sql i seed.sql.
-- Ne mijenja postojeće tabele profiles, vehicles, zones, tariffs, sessions ili payments.

begin;

create table if not exists public.staff_members (
  user_id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null,
  employee_no text unique,
  phone text,
  role text not null check (role in (
    'superadmin','company_admin','director','finance','cashier','operator'
  )),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.permit_products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  permit_type text not null check (permit_type in (
    'hourly','daily','monthly','yearly','resident','special'
  )),
  duration_days integer check (duration_days is null or duration_days > 0),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'BAM' check (currency = 'BAM'),
  zone_id uuid references public.zones(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.parking_permits (
  id uuid primary key default gen_random_uuid(),
  permit_no text not null unique,
  product_id uuid not null references public.permit_products(id) on delete restrict,
  owner_user_id uuid references auth.users(id) on delete set null,
  owner_name text not null,
  owner_contact text,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  plate text not null,
  zone_id uuid references public.zones(id) on delete restrict,
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  status text not null default 'valid' check (status in ('valid','expired','cancelled','suspended')),
  sold_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parking_permit_validity check (valid_until > valid_from),
  constraint parking_permit_plate_format check (plate = upper(regexp_replace(plate, '\s+', '', 'g')))
);
create index if not exists parking_permits_plate_validity_idx
  on public.parking_permits (plate, valid_from, valid_until) where status = 'valid';
create index if not exists parking_permits_owner_idx on public.parking_permits(owner_user_id);

create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  location text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  register_id uuid not null references public.cash_registers(id) on delete restrict,
  cashier_user_id uuid not null references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  opening_amount_cents integer not null default 0 check (opening_amount_cents >= 0),
  closed_at timestamptz,
  expected_amount_cents integer check (expected_amount_cents is null or expected_amount_cents >= 0),
  counted_amount_cents integer check (counted_amount_cents is null or counted_amount_cents >= 0),
  closing_note text,
  status text not null default 'open' check (status in ('open','closed')),
  constraint cash_shift_close_state check (
    (status = 'open' and closed_at is null) or
    (status = 'closed' and closed_at is not null and counted_amount_cents is not null)
  )
);
create unique index if not exists one_open_shift_per_cashier
  on public.cash_shifts(cashier_user_id) where status = 'open';

create table if not exists public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid references public.cash_shifts(id) on delete restrict,
  permit_id uuid references public.parking_permits(id) on delete restrict,
  session_id uuid references public.sessions(id) on delete restrict,
  cashier_user_id uuid references auth.users(id) on delete set null,
  transaction_type text not null check (transaction_type in ('sale','refund','adjustment')),
  payment_method text not null check (payment_method in ('cash','card','online','other')),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'BAM' check (currency = 'BAM'),
  status text not null default 'succeeded' check (status in ('pending','succeeded','failed','refunded')),
  plate text,
  external_reference text,
  note text,
  created_at timestamptz not null default now(),
  constraint transaction_has_source check (permit_id is not null or session_id is not null or transaction_type = 'adjustment'),
  constraint cash_method_requires_shift check (payment_method <> 'cash' or shift_id is not null)
);
create index if not exists cash_transactions_created_idx on public.cash_transactions(created_at desc);
create index if not exists cash_transactions_shift_idx on public.cash_transactions(shift_id);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs(actor_user_id, created_at desc);

-- Provjera ovlaštenja radi se na serveru, ne na osnovu vrijednosti poslanih iz aplikacije.
create or replace function public.has_staff_role(p_roles text[])
returns boolean
language sql stable security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.staff_members sm
    where sm.user_id = auth.uid() and sm.active and sm.role = any(p_roles)
  );
$$;
revoke all on function public.has_staff_role(text[]) from public, anon;
grant execute on function public.has_staff_role(text[]) to authenticated;

-- RLS je uključen na svim novim tabelama.
alter table public.staff_members enable row level security;
alter table public.permit_products enable row level security;
alter table public.parking_permits enable row level security;
alter table public.cash_registers enable row level security;
alter table public.cash_shifts enable row level security;
alter table public.cash_transactions enable row level security;
alter table public.audit_logs enable row level security;

-- Uposlenik vidi vlastiti profil; rukovodeće uloge mogu pregledati tim.
drop policy if exists staff_select on public.staff_members;
create policy staff_select on public.staff_members for select to authenticated
using (user_id = auth.uid() or public.has_staff_role(array['superadmin','company_admin','director','finance']));
drop policy if exists staff_manage on public.staff_members;
create policy staff_manage on public.staff_members for all to authenticated
using (public.has_staff_role(array['superadmin','company_admin']))
with check (public.has_staff_role(array['superadmin','company_admin']));

-- Katalog proizvoda čitaju zaposleni; administracija samo ovlaštene uloge.
drop policy if exists permit_products_read on public.permit_products;
create policy permit_products_read on public.permit_products for select to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','finance','cashier','operator']));
drop policy if exists permit_products_manage on public.permit_products;
create policy permit_products_manage on public.permit_products for all to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','operator']))
with check (public.has_staff_role(array['superadmin','company_admin','director','operator']));

-- Karte: kontrolor namjerno NEMA direktan SELECT jer tabela sadrži ime i kontakt vlasnika.
-- Kontrolorski pristup će ići kroz poseban RPC koji vraća samo podatke potrebne za provjeru.
drop policy if exists permits_read on public.parking_permits;
create policy permits_read on public.parking_permits for select to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','finance','cashier','operator']));
drop policy if exists permits_manage on public.parking_permits;
create policy permits_manage on public.parking_permits for all to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','cashier','operator']))
with check (public.has_staff_role(array['superadmin','company_admin','director','cashier','operator']));

-- Blagajne i smjene.
drop policy if exists registers_read on public.cash_registers;
create policy registers_read on public.cash_registers for select to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','finance','cashier']));
drop policy if exists registers_manage on public.cash_registers;
create policy registers_manage on public.cash_registers for all to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director']))
with check (public.has_staff_role(array['superadmin','company_admin','director']));
drop policy if exists shifts_read on public.cash_shifts;
create policy shifts_read on public.cash_shifts for select to authenticated
using (cashier_user_id = auth.uid() or public.has_staff_role(array['superadmin','company_admin','director','finance']));
drop policy if exists shifts_manage on public.cash_shifts;
create policy shifts_manage on public.cash_shifts for all to authenticated
using (cashier_user_id = auth.uid() or public.has_staff_role(array['superadmin','company_admin','director','finance']))
with check ((cashier_user_id = auth.uid() and public.has_staff_role(array['cashier','superadmin','company_admin','director']))
  or public.has_staff_role(array['superadmin','company_admin','director','finance']));

-- Transakcije su neizmjenjiva finansijska evidencija: nema UPDATE/DELETE dozvola.
drop policy if exists transactions_read on public.cash_transactions;
create policy transactions_read on public.cash_transactions for select to authenticated
using (cashier_user_id = auth.uid() or public.has_staff_role(array['superadmin','company_admin','director','finance']));
drop policy if exists transactions_insert on public.cash_transactions;
create policy transactions_insert on public.cash_transactions for insert to authenticated
with check (cashier_user_id = auth.uid() and public.has_staff_role(array['superadmin','company_admin','director','cashier']));

-- Audit zapise mogu čitati samo rukovodstvo/finansije. Upis ćemo raditi kontrolisanim RPC-jem.
drop policy if exists audit_read on public.audit_logs;
create policy audit_read on public.audit_logs for select to authenticated
using (public.has_staff_role(array['superadmin','company_admin','director','finance']));

revoke all on public.staff_members, public.permit_products, public.parking_permits,
  public.cash_registers, public.cash_shifts, public.cash_transactions, public.audit_logs
  from anon, authenticated;

grant select on public.staff_members, public.permit_products, public.parking_permits,
  public.cash_registers, public.cash_shifts, public.cash_transactions, public.audit_logs
  to authenticated;
grant insert, update, delete on public.staff_members to authenticated;
grant insert, update, delete on public.permit_products, public.parking_permits,
  public.cash_registers, public.cash_shifts to authenticated;
grant insert on public.cash_transactions to authenticated;
grant usage, select on sequence public.audit_logs_id_seq to authenticated;

commit;
