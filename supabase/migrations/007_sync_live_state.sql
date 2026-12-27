-- =====================================================================
-- 007_sync_live_state.sql  |  Upisuje u repozitorij ono što je u pravoj bazi nastalo izvan migracija
-- NA PRAVOJ (ŽIVOJ) BAZI NIJE POTREBNO POKRETATI: tamo sve ovo već postoji. Ide u repozitorij da se baza može
-- ponovo napraviti od nule. Ako se ipak pokrene, sigurno je (ponovo pravi isto) i može se pokrenuti više puta.
--
-- Provjera: baza napravljena iz migracija 001-007 poređena je sa ispisom prave baze (tabele, kolone, ograničenja,
-- politike, potpisi funkcija): razlika nema. Tijela funkcija koja nisu Geminijeva uzeta su iz ispisa prave baze.
-- Služi tome da se baza iz repozitorija može ponovo napraviti od nule i da bude ISTA kao prava.
-- Izvor: ispis prave baze od 25.12.2026 (introspect_structure/functions/more) i Geminijeve migracije
-- 20261225000000_sync_and_secure_rpcs.sql i 20261225000100_cleanup_rls_policies.sql (ugrađene ovdje).
-- Ovdje se NE mijenja ponašanje. Popravke pravila su u sljedećoj migraciji (008).
-- =====================================================================

-- ---------- kolone koje su dodane izvan migracija ----------
alter table public.zones alter column geom drop not null;
alter table public.zones
  add column if not exists color text,
  add column if not exists center_lat double precision,
  add column if not exists center_lng double precision,
  add column if not exists radius_m integer default 500;

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists username text;
do $$
begin
  if not exists (select 1 from pg_constraint c
                  where c.conrelid = 'public.profiles'::regclass and c.contype = 'u'
                    and c.conkey = array[(select attnum from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'username')]) then
    alter table public.profiles add constraint profiles_username_key unique (username);
  end if;
end $$;

alter table public.permit_types
  add column if not exists valid_days integer[] default '{1,2,3,4,5,6,7}'::integer[],
  add column if not exists valid_from_hour integer default 0,
  add column if not exists valid_to_hour integer default 24;

alter table public.permits
  add column if not exists phone text,
  add column if not exists note text;

-- ---------- nove tabele ----------
create table if not exists public.parking_lots (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.zones(id) on delete restrict,
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  radius_m integer default 120,
  capacity integer,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.parking_lots enable row level security;
drop policy if exists parking_lots_read_all    on public.parking_lots;
drop policy if exists parking_lots_admin_insert on public.parking_lots;
drop policy if exists parking_lots_admin_update on public.parking_lots;
drop policy if exists parking_lots_admin_delete on public.parking_lots;
create policy parking_lots_read_all on public.parking_lots for select to public using (true);
create policy parking_lots_admin_insert on public.parking_lots for insert to authenticated
  with check (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
create policy parking_lots_admin_update on public.parking_lots for update to authenticated
  using (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
create policy parking_lots_admin_delete on public.parking_lots for delete to authenticated
  using (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
grant select, insert, update, delete on public.parking_lots to authenticated;

create table if not exists public.permit_type_zones (
  permit_type_id uuid not null references public.permit_types(id) on delete cascade,
  zone_id uuid not null references public.zones(id) on delete cascade,
  primary key (permit_type_id, zone_id)
);

alter table public.sessions add column if not exists parking_lot_id uuid references public.parking_lots(id) on delete set null;

-- ---------- politike za zones (Gemini) ----------
drop policy if exists zones_admin_insert on public.zones;
create policy zones_admin_insert on public.zones for insert to authenticated with check (public.has_role('admin'));
drop policy if exists zones_admin_delete on public.zones;
create policy zones_admin_delete on public.zones for delete to authenticated
  using (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'));

-- ---------- funkcije ----------
-- (promijenjen potpis ili tip rezultata: prvo se brišu stare verzije)
drop function if exists public.start_session(uuid, uuid, text);
drop function if exists public.start_session(uuid, uuid, text, uuid);
drop function if exists public.staff_permits(text, text, integer, integer);
drop function if exists public.my_sessions();
drop function if exists public.staff_shifts(timestamptz, timestamptz);
drop function if exists public.admin_list_staff();
drop function if exists public.staff_report_payments(timestamptz, timestamptz);

create or replace function public.admin_extend_permit(p_permit_id uuid, p_new_valid_to timestamp with time zone)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  perform public.require_role('admin');
  update public.permits
     set valid_to = p_new_valid_to
   where id = p_permit_id;
end $function$;

create or replace function public.admin_update_permit(p_permit_id uuid, p_plate text, p_holder_label text default null::text, p_phone text default null::text, p_note text default null::text)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  perform public.require_role('admin');
  update public.permits
     set plate = public.normalize_plate_text(p_plate),
         holder_label = nullif(trim(p_holder_label), ''),
         phone = nullif(trim(p_phone), ''),
         note = nullif(trim(p_note), '')
   where id = p_permit_id;
end $function$;

create or replace function public.admin_update_profile(p_user_id uuid, p_full_name text, p_username text)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  perform public.require_role('admin');
  update public.profiles
  set
    full_name = nullif(trim(p_full_name), ''),
    username = nullif(lower(trim(p_username)), '')
  where id = p_user_id;
end $function$;

-- UPOZORENJE: ova funkcija vraća e-mail na osnovu korisničkog imena i dostupna je prije prijave.
-- Vidi docs/STATUS.md, nalaz 1. Ostavljena je ovakva jer je prava baza ovakva; odluka o uklanjanju je vlasnikova.
create or replace function public.email_for_username(p_username text)
 returns text language sql stable security definer set search_path to 'public', 'auth'
as $function$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(p_username))
  limit 1;
$function$;

create or replace function public.locate_parking_lot(p_lat double precision, p_lng double precision)
 returns table(lot_id uuid, lot_name text, zone_id uuid, distance_m double precision)
 language sql stable security definer set search_path to 'public'
as $function$
  with dists as (
    select
      pl.id as lot_id,
      pl.name as lot_name,
      pl.zone_id,
      coalesce(pl.radius_m, 120) as radius_m,
      6371000 * 2 * asin(
        sqrt(
          power(sin(radians((pl.lat - p_lat) / 2)), 2) +
          cos(radians(p_lat)) * cos(radians(pl.lat)) *
          power(sin(radians((pl.lng - p_lng) / 2)), 2)
        )
      ) as distance_m
    from public.parking_lots pl
    where pl.active = true
      and pl.lat is not null
      and pl.lng is not null
  )
  select d.lot_id, d.lot_name, d.zone_id, d.distance_m
  from dists d
  where d.distance_m <= greatest(d.radius_m, 500)
  order by d.distance_m asc
  limit 1;
$function$;

create or replace function public.my_sessions()
 returns table(id uuid, status text, start_at timestamp with time zone, end_at timestamp with time zone, total_cents integer, currency text, plate text, zone_id uuid, zone_city text, zone_code text, zone_name text, parking_lot_name text, receipt_number text)
 language sql stable security definer set search_path to 'public'
as $function$
  select s.id,
         case when s.status = 'active' and s.end_at <= now() then 'expired' else s.status end,
         s.start_at, s.end_at, s.total_cents, s.currency,
         v.plate, z.id, z.city, z.code, z.name,
         pl.name,
         (select p.receipt_number from public.payments p
           where p.session_id = s.id and p.kind = 'start' limit 1)
  from public.sessions s
  join public.vehicles v on v.id = s.vehicle_id
  join public.zones z on z.id = s.zone_id
  left join public.parking_lots pl on pl.id = s.parking_lot_id
  where s.user_id = auth.uid()
  order by s.start_at desc
  limit 200;
$function$;

create or replace function public.start_session(p_vehicle_id uuid, p_tariff_id uuid, p_idempotency_key text, p_parking_lot_id uuid default null::uuid)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  existing uuid;
  t public.tariffs;
  sid uuid;
  valid_lot_id uuid := null;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'bad_idempotency_key';
  end if;

  select p.session_id into existing from public.payments p
   where p.user_id = uid and p.idempotency_key = p_idempotency_key;
  if existing is not null then return existing; end if;

  if not exists (select 1 from public.vehicles v where v.id = p_vehicle_id and v.user_id = uid) then
    raise exception 'vehicle_not_found';
  end if;

  select tt.* into t from public.tariffs tt
    join public.zones z on z.id = tt.zone_id
   where tt.id = p_tariff_id and tt.active and z.active;
  if not found then raise exception 'tariff_not_found'; end if;

  -- Ako je poslano parkiralište, potvrdi da je aktivno i pripada istoj zoni
  if p_parking_lot_id is not null then
    select pl.id into valid_lot_id
    from public.parking_lots pl
    where pl.id = p_parking_lot_id
      and pl.zone_id = t.zone_id
      and pl.active = true;
  end if;

  begin
    insert into public.sessions (
      user_id, vehicle_id, zone_id, tariff_id, parking_lot_id,
      start_at, end_at, status, total_cents, currency
    )
    values (
      uid, p_vehicle_id, t.zone_id, t.id, valid_lot_id,
      now(), now() + make_interval(mins => t.duration_minutes),
      'active', t.price_cents, t.currency
    )
    returning id into sid;
  exception when exclusion_violation then
    raise exception 'vehicle_already_parked';
  end;

  insert into public.payments (
    session_id, user_id, provider, provider_ref,
    idempotency_key, kind, amount_cents, currency,
    status, receipt_number
  )
  values (
    sid, uid, 'fake', 'fake-' || sid, p_idempotency_key, 'start',
    t.price_cents, t.currency, 'succeeded',
    'R-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_seq')::text, 6, '0')
  );

  return sid;
end $function$;

create or replace function public.staff_permits(p_plate text default null::text, p_status text default null::text, p_limit integer default 50, p_offset integer default 0)
 returns table(id uuid, plate text, type_name text, valid_from timestamp with time zone, valid_to timestamp with time zone, status text, sold_channel text, price_cents integer, currency text, holder_label text, buyer_email text, phone text, note text, created_at timestamp with time zone)
 language plpgsql stable security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
begin
  perform public.require_role('admin', 'finance');
  if p_status is not null and p_status not in ('active', 'cancelled') then
    raise exception 'bad_status';
  end if;
  return query
  select pe.id,
         pe.plate,
         pt.name,
         pe.valid_from,
         pe.valid_to,
         pe.status,
         pe.sold_channel,
         pe.price_cents,
         pe.currency,
         pe.holder_label,
         case when public.app_role() = 'admin' then u.email::text end,
         pe.phone,
         pe.note,
         pe.created_at
    from public.permits pe
    join public.permit_types pt on pt.id = pe.permit_type_id
    left join auth.users u on u.id = pe.user_id
   where (pl = '' or pe.plate like pl || '%')
     and (p_status is null or pe.status = p_status)
   order by pe.created_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $function$;

-- Geminijeve funkcije (iz njegove migracije 20261225000000), doslovno:
-- 1) admin_list_staff: samo admin
create or replace function public.admin_list_staff()
returns table(
  id uuid,
  email text,
  role text,
  full_name text,
  username text,
  created_at timestamp with time zone
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin');
  return query
  select
    u.id,
    u.email::text,
    p.role,
    p.full_name,
    p.username,
    u.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role in ('inspector', 'cashier', 'finance', 'admin')
  order by u.created_at desc;
end;
$function$;

-- 2) staff_report_payments: samo admin i finance
create or replace function public.staff_report_payments(
  p_from timestamp with time zone,
  p_to timestamp with time zone
)
returns table(
  id uuid,
  created_at timestamp with time zone,
  amount_cents integer,
  currency text,
  method text,
  channel text,
  status text,
  receipt_number text,
  plate text,
  kind text,
  cashier_name text,
  cashier_email text,
  permit_type_name text,
  permit_valid_from timestamp with time zone,
  permit_valid_to timestamp with time zone,
  violation_number text
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin', 'finance');
  return query
  select
    pay.id,
    pay.created_at,
    pay.amount_cents,
    pay.currency,
    pay.method,
    pay.channel,
    pay.status,
    pay.receipt_number,
    coalesce(pm.plate, v.plate) as plate,
    pay.kind,
    pr.full_name as cashier_name,
    u.email::text as cashier_email,
    pt.name as permit_type_name,
    pm.valid_from as permit_valid_from,
    pm.valid_to as permit_valid_to,
    v.number as violation_number
  from public.payments pay
  left join public.cash_shifts cs on cs.id = pay.shift_id
  left join public.profiles pr on pr.id = cs.cashier_id
  left join auth.users u on u.id = cs.cashier_id
  left join public.permits pm on pm.id = pay.permit_id
  left join public.permit_types pt on pt.id = pm.permit_type_id
  left join public.violations v on v.id = pay.violation_id
  where pay.created_at >= p_from
    and pay.created_at <= p_to
    and pay.status in ('succeeded', 'paid')
  order by pay.created_at desc
  limit 1000;
end;
$function$;

-- 3) staff_shifts: samo admin i finance
create or replace function public.staff_shifts(
  p_from timestamp with time zone,
  p_to timestamp with time zone
)
returns table(
  id uuid,
  cashier_name text,
  cashier_email text,
  opened_at timestamp with time zone,
  closed_at timestamp with time zone,
  opening_cash_cents integer,
  expected_cash_cents integer,
  counted_cash_cents integer,
  difference_cents integer,
  note text
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin', 'finance');
  return query
  select
    cs.id,
    pr.full_name as cashier_name,
    u.email::text as cashier_email,
    cs.opened_at,
    cs.closed_at,
    cs.opening_cash_cents,
    cs.expected_cash_cents,
    cs.counted_cash_cents,
    case
      when cs.counted_cash_cents is not null and cs.expected_cash_cents is not null
        then (cs.counted_cash_cents - cs.expected_cash_cents)
      else null
    end as difference_cents,
    cs.note
  from public.cash_shifts cs
  left join public.profiles pr on pr.id = cs.cashier_id
  left join auth.users u on u.id = cs.cashier_id
  where cs.opened_at >= p_from
    and cs.opened_at <= p_to
  order by cs.opened_at desc;
end;
$function$;

-- ---------- prava za funkcije iz ove migracije: samo prijavljeni korisnici (kao u 006) ----------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.proname in ('admin_extend_permit', 'admin_update_permit', 'admin_update_profile', 'admin_list_staff',
                         'locate_parking_lot', 'my_sessions', 'start_session', 'staff_permits',
                         'staff_report_payments', 'staff_shifts')
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- ---------- tabele i kolone koje 006 ne vidi na svježoj bazi (tamo još ne postoje) ----------
do $$
declare ins_cols text; upd_cols text;
begin
  alter table public.permit_type_zones enable row level security;
  drop policy if exists permit_type_zones_read  on public.permit_type_zones;
  drop policy if exists permit_type_zones_admin on public.permit_type_zones;
  create policy permit_type_zones_read  on public.permit_type_zones for select to authenticated using (true);
  create policy permit_type_zones_admin on public.permit_type_zones for all to authenticated
    using (public.has_role('admin')) with check (public.has_role('admin'));
  grant select, insert, update, delete on public.permit_type_zones to authenticated;

  select string_agg(quote_ident(column_name), ', ') into ins_cols from information_schema.columns
   where table_schema = 'public' and table_name = 'zones'
     and column_name in ('city', 'code', 'name', 'active', 'color', 'center_lat', 'center_lng', 'radius_m');
  select string_agg(quote_ident(column_name), ', ') into upd_cols from information_schema.columns
   where table_schema = 'public' and table_name = 'zones'
     and column_name in ('color', 'center_lat', 'center_lng', 'radius_m');
  execute format('grant insert (%s) on public.zones to authenticated', ins_cols);
  execute format('grant update (%s) on public.zones to authenticated', upd_cols);
end $$;
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
