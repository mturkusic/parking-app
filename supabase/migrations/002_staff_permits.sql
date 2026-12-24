-- ============================================================================
-- Faza 1: osoblje (uloge), karte, računi, blagajničke smjene, evidencija radnji
-- Pokreni JEDNOM, poslije 001_init.sql (SQL Editor -> New query -> Run).
--
-- Uloge: user (vozač), inspector (kontrolor), cashier (blagajnik),
--        finance (finansije), admin.
-- Načelo: svako vidi i radi samo ono što mu treba. Osoblje ne piše direktno u
-- tabele, nego kroz funkcije koje provjeravaju ulogu i upisuju trag u audit_log.
-- Računi imaju polja za fiskalizaciju, ali su zasad "not_fiscalized" (probno).
-- ============================================================================

-- --------------------------------------------------------------------- uloge --
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('user','inspector','cashier','finance','admin'));

create function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select p.role from public.profiles p where p.id = auth.uid()), 'anon')
$$;

create function public.has_role(variadic r text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_role() = any(r)
$$;

create function public.require_role(variadic r text[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(variadic r) then raise exception 'forbidden'; end if;
end $$;

-- Tablica se svuda sprema samo kao VELIKA SLOVA i BROJEVI (bez razmaka i crtica),
-- pa "A12-B-345", "a12 b 345" i "A12B345" znače istu tablicu.
create function public.normalize_plate_text(p text) returns text
language sql immutable as $$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
$$;

-- isto pravilo i za vozila iz 001 (trigger se zamjenjuje, a postojeće tablice ispravljaju)
create or replace function public.normalize_plate() returns trigger
language plpgsql as $f$
begin
  -- pravilo je ispisano ovdje (ne poziva drugu funkciju) jer trigger radi s pravima korisnika
  new.plate := regexp_replace(upper(coalesce(new.plate, '')), '[^A-Z0-9]', '', 'g');
  new.updated_at := now();
  return new;
end $f$;

update public.vehicles v
   set plate = public.normalize_plate_text(v.plate)
 where v.plate <> public.normalize_plate_text(v.plate)
   and not exists (select 1 from public.vehicles o
                    where o.user_id is not distinct from v.user_id
                      and o.id <> v.id
                      and o.plate = public.normalize_plate_text(v.plate));

create function public.next_receipt_number() returns text
language sql security definer set search_path = public as $$
  select 'R-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_seq')::text, 6, '0')
$$;

-- Kraj karte u lokalnom vremenu (Sarajevo): mjesec od 15.1. 10:00 ističe 15.2. 10:00
create function public.permit_end(p_start timestamptz, p_unit text, p_count integer)
returns timestamptz language sql immutable as $$
  select ((p_start at time zone 'Europe/Sarajevo') + case p_unit
            when 'minute' then make_interval(mins => p_count)
            when 'day'    then make_interval(days => p_count)
            when 'month'  then make_interval(months => p_count)
            when 'year'   then make_interval(years => p_count)
          end) at time zone 'Europe/Sarajevo'
$$;

-- --------------------------------------------------------- evidencija radnji --
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb not null default '{}'
);
create index on public.audit_log (at desc);
create index on public.audit_log (actor_id, at desc);

create function public.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log_is_append_only'; end $$;

create trigger audit_log_no_change
  before update or delete on public.audit_log
  for each row execute function public.audit_immutable();

create function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, details)
  values (auth.uid(), public.app_role(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'));
$$;

-- --------------------------------------------------------- blagajničke smjene --
create table public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  cashier_id uuid not null references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_cash_cents integer not null default 0 check (opening_cash_cents >= 0),
  expected_cash_cents integer,
  counted_cash_cents integer check (counted_cash_cents is null or counted_cash_cents >= 0),
  note text
);
create unique index one_open_shift_per_cashier on public.cash_shifts (cashier_id) where closed_at is null;
create index on public.cash_shifts (cashier_id, opened_at desc);

-- ---------------------------------------------------------------------- karte --
create table public.permit_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('hourly','daily','monthly','yearly')),
  period_unit text not null check (period_unit in ('minute','day','month','year')),
  period_count integer not null check (period_count > 0),
  city text not null,
  zone_id uuid references public.zones(id) on delete restrict,  -- null = sve zone u gradu
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'BAM',
  sold_online boolean not null default true,
  sold_at_counter boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (city, name)
);

create table public.permits (
  id uuid primary key default gen_random_uuid(),
  permit_type_id uuid not null references public.permit_types(id) on delete restrict,
  user_id uuid references auth.users(id) on delete set null,   -- prazno za kupca s blagajne
  plate text not null,
  holder_label text,                                            -- nije obavezno (minimizacija podataka)
  city text not null,
  zone_id uuid references public.zones(id) on delete restrict,
  valid_from timestamptz not null,
  valid_to timestamptz not null,
  status text not null default 'active' check (status in ('active','cancelled')),
  sold_channel text not null check (sold_channel in ('app','web','cashier')),
  sold_by uuid references auth.users(id) on delete set null,
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'BAM',
  created_at timestamptz not null default now(),
  constraint permit_time_valid check (valid_to > valid_from),
  -- ista tablica ne može imati dvije aktivne karte istog obima koje se preklapaju
  constraint permits_no_overlap exclude using gist (
    plate with =,
    city with =,
    (coalesce(zone_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    tstzrange(valid_from, valid_to) with &&
  ) where (status = 'active')
);
create index on public.permits (plate, status, valid_to);
create index on public.permits (user_id);
create index on public.permits (sold_by, created_at desc);

-- ------------------------------------------------- plaćanja: sesije I karte --
alter table public.payments alter column session_id drop not null;
alter table public.payments alter column user_id drop not null;
alter table public.payments add column permit_id uuid references public.permits(id) on delete restrict;
alter table public.payments add column channel text not null default 'app'
  check (channel in ('app','web','cashier'));
alter table public.payments add column method text not null default 'card'
  check (method in ('card','cash'));
alter table public.payments add column cashier_id uuid references auth.users(id) on delete set null;
alter table public.payments add column shift_id uuid references public.cash_shifts(id) on delete restrict;
alter table public.payments drop constraint payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in ('start','extend','permit'));
alter table public.payments add constraint payments_one_target check (num_nonnulls(session_id, permit_id) = 1);
create unique index payments_cashier_key on public.payments (cashier_id, idempotency_key)
  where cashier_id is not null;
create index on public.payments (created_at desc);
create index on public.payments (permit_id);

-- ------------------------------------------------------------------- računi --
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  issued_at timestamptz not null default now(),
  total_cents integer not null check (total_cents >= 0),
  currency text not null default 'BAM',
  issued_by uuid references auth.users(id) on delete set null,
  -- Fiskalizacija: popunjava se kad se izabere certificirani uređaj/softver ili kad
  -- izađu pravilnici (Zakon o fiskalizaciji transakcija FBiH, 9/26). Do tada: not_fiscalized.
  fiscal_status text not null default 'not_fiscalized'
    check (fiscal_status in ('not_fiscalized','pending','fiscalized','failed')),
  fiscal_ref text,
  fiscal_qr text,
  fiscal_at timestamptz
);
create index on public.receipts (fiscal_status);

create function public.make_receipt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'succeeded' and new.receipt_number is not null then
    insert into public.receipts (receipt_number, payment_id, total_cents, currency, issued_by)
    values (new.receipt_number, new.id, new.amount_cents, new.currency, new.cashier_id)
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger payments_receipt after insert on public.payments
  for each row execute function public.make_receipt();

-- računi za plaćanja koja već postoje
insert into public.receipts (receipt_number, payment_id, total_cents, currency)
select p.receipt_number, p.id, p.amount_cents, p.currency
from public.payments p
where p.status = 'succeeded' and p.receipt_number is not null
on conflict do nothing;

-- ------------------------------------------------ brisanje podataka (zakon) --
-- Račune i iznose zadržavamo (knjigovodstvo), a vezu s osobom i tablice brišemo.
alter table public.sessions drop constraint sessions_user_id_fkey;
alter table public.sessions alter column user_id drop not null;
alter table public.sessions add constraint sessions_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

alter table public.payments drop constraint payments_user_id_fkey;
alter table public.payments add constraint payments_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

alter table public.vehicles drop constraint vehicles_user_id_fkey;
alter table public.vehicles alter column user_id drop not null;
alter table public.vehicles add constraint vehicles_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

alter table public.deletion_requests drop constraint deletion_requests_user_id_fkey;
alter table public.deletion_requests alter column user_id drop not null;
alter table public.deletion_requests add constraint deletion_requests_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- ============================================================== FUNKCIJE ====

-- Vozač kupuje kartu (aplikacija ili web). LAŽNO PLAĆANJE dok nema procesora.
create function public.buy_permit(
  p_permit_type_id uuid, p_vehicle_id uuid, p_idempotency_key text,
  p_channel text default 'app', p_valid_from timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  pt public.permit_types;
  v public.vehicles;
  start_ts timestamptz;
  pid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_channel not in ('app','web') then raise exception 'bad_channel'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'bad_idempotency_key';
  end if;

  select p.permit_id into existing from public.payments p
   where p.user_id = uid and p.idempotency_key = p_idempotency_key;
  if existing is not null then return existing; end if;

  select * into v from public.vehicles where id = p_vehicle_id and user_id = uid;
  if not found then raise exception 'vehicle_not_found'; end if;

  select * into pt from public.permit_types
   where id = p_permit_type_id and active and sold_online;
  if not found then raise exception 'permit_type_not_found'; end if;

  start_ts := coalesce(p_valid_from, now());
  if start_ts < now() - interval '5 minutes' or start_ts > now() + interval '90 days' then
    raise exception 'bad_start';
  end if;

  begin
    insert into public.permits (permit_type_id, user_id, plate, city, zone_id,
                                valid_from, valid_to, sold_channel, price_cents, currency)
    values (pt.id, uid, v.plate, pt.city, pt.zone_id, start_ts,
            public.permit_end(start_ts, pt.period_unit, pt.period_count),
            p_channel, pt.price_cents, pt.currency)
    returning id into pid;
  exception when exclusion_violation then
    raise exception 'permit_overlap';
  end;

  insert into public.payments (permit_id, user_id, provider, provider_ref, idempotency_key,
                               kind, amount_cents, currency, status, receipt_number, channel, method)
  values (pid, uid, 'fake', 'fake-' || pid, p_idempotency_key, 'permit',
          pt.price_cents, pt.currency, 'succeeded', public.next_receipt_number(), p_channel, 'card');

  return pid;
end $$;

-- Blagajnik otvara smjenu
create function public.open_shift(p_opening_cents integer default 0) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  perform public.require_role('cashier','admin');
  begin
    insert into public.cash_shifts (cashier_id, opening_cash_cents)
    values (auth.uid(), greatest(coalesce(p_opening_cents, 0), 0))
    returning id into sid;
  exception when unique_violation then
    raise exception 'shift_already_open';
  end;
  perform public.write_audit('open_shift', 'cash_shift', sid::text,
    jsonb_build_object('opening_cents', p_opening_cents));
  return sid;
end $$;

-- Blagajnik zatvara smjenu: sistem računa koliko gotovine treba biti u kasi
create function public.close_shift(p_counted_cents integer, p_note text default null)
returns table (expected_cents integer, counted_cents integer, difference_cents integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  s public.cash_shifts;
  exp integer;
begin
  perform public.require_role('cashier','admin');
  if p_counted_cents is null or p_counted_cents < 0 then raise exception 'bad_amount'; end if;

  select * into s from public.cash_shifts
   where cashier_id = auth.uid() and closed_at is null for update;
  if not found then raise exception 'no_open_shift'; end if;

  exp := s.opening_cash_cents + coalesce((
    select sum(p.amount_cents)::integer from public.payments p
     where p.shift_id = s.id and p.method = 'cash' and p.status = 'succeeded'), 0);

  update public.cash_shifts
     set closed_at = now(), expected_cash_cents = exp,
         counted_cash_cents = p_counted_cents, note = p_note
   where id = s.id;

  perform public.write_audit('close_shift', 'cash_shift', s.id::text,
    jsonb_build_object('expected_cents', exp, 'counted_cents', p_counted_cents,
                       'difference_cents', p_counted_cents - exp));
  return query select exp, p_counted_cents, p_counted_cents - exp;
end $$;

-- Prodaja karte na blagajni (kupac ne mora imati nalog). Traži otvorenu smjenu.
create function public.sell_permit_counter(
  p_permit_type_id uuid, p_plate text, p_method text, p_idempotency_key text,
  p_holder text default null, p_valid_from timestamptz default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  existing uuid;
  pl text := public.normalize_plate_text(p_plate);
  pt public.permit_types;
  start_ts timestamptz;
  pid uuid;
begin
  perform public.require_role('cashier','admin');
  if p_method not in ('cash','card') then raise exception 'bad_method'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'bad_idempotency_key';
  end if;
  if pl !~ '^[A-Z0-9]{3,12}$' then raise exception 'bad_plate'; end if;

  select p.permit_id into existing from public.payments p
   where p.cashier_id = uid and p.idempotency_key = p_idempotency_key;
  if existing is not null then return existing; end if;

  select id into sid from public.cash_shifts where cashier_id = uid and closed_at is null;
  if sid is null then raise exception 'no_open_shift'; end if;

  select * into pt from public.permit_types
   where id = p_permit_type_id and active and sold_at_counter;
  if not found then raise exception 'permit_type_not_found'; end if;

  start_ts := coalesce(p_valid_from, now());
  if start_ts < now() - interval '5 minutes' or start_ts > now() + interval '90 days' then
    raise exception 'bad_start';
  end if;

  begin
    insert into public.permits (permit_type_id, user_id, plate, holder_label, city, zone_id,
                                valid_from, valid_to, sold_channel, sold_by, price_cents, currency)
    values (pt.id, null, pl, nullif(trim(p_holder), ''), pt.city, pt.zone_id, start_ts,
            public.permit_end(start_ts, pt.period_unit, pt.period_count),
            'cashier', uid, pt.price_cents, pt.currency)
    returning id into pid;
  exception when exclusion_violation then
    raise exception 'permit_overlap';
  end;

  insert into public.payments (permit_id, user_id, provider, provider_ref, idempotency_key, kind,
                               amount_cents, currency, status, receipt_number, channel, method,
                               cashier_id, shift_id)
  values (pid, null, 'counter', 'counter-' || pid, p_idempotency_key, 'permit',
          pt.price_cents, pt.currency, 'succeeded', public.next_receipt_number(), 'cashier', p_method,
          uid, sid);

  perform public.write_audit('sell_permit', 'permit', pid::text,
    jsonb_build_object('method', p_method, 'amount_cents', pt.price_cents, 'permit_type', pt.name));
  return pid;
end $$;

-- Provjera tablice (kontrolor): vraća samo važi / ne važi, bez podataka o vlasniku
create function public.check_plate(p_plate text, p_zone_id uuid)
returns table (valid boolean, source text, valid_until timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
  z public.zones;
  until_ts timestamptz;
  src text;
begin
  perform public.require_role('inspector','cashier','admin');
  if pl !~ '^[A-Z0-9]{3,12}$' then raise exception 'bad_plate'; end if;
  select * into z from public.zones where id = p_zone_id;
  if not found then raise exception 'zone_not_found'; end if;

  select s.end_at into until_ts
    from public.sessions s join public.vehicles v on v.id = s.vehicle_id
   where v.plate = pl and s.zone_id = p_zone_id and s.status = 'active'
     and s.start_at <= now() and s.end_at > now()
   order by s.end_at desc limit 1;
  if found then src := 'session'; end if;

  if src is null then
    select pe.valid_to into until_ts
      from public.permits pe
     where pe.plate = pl and pe.status = 'active'
       and pe.valid_from <= now() and pe.valid_to > now()
       and (pe.zone_id = p_zone_id or (pe.zone_id is null and pe.city = z.city))
     order by pe.valid_to desc limit 1;
    if found then src := 'permit'; end if;
  end if;

  perform public.write_audit('check_plate', 'plate', pl,
    jsonb_build_object('zone_id', p_zone_id, 'valid', src is not null, 'source', coalesce(src, 'none')));

  if src is null then
    return query select false, 'none'::text, null::timestamptz;
  else
    return query select true, src, until_ts;
  end if;
end $$;

-- Pregled uplata (admin i finansije). E-mail kupca vidi samo admin.
create function public.staff_payments(
  p_from timestamptz, p_to timestamptz, p_channel text default null,
  p_limit integer default 100, p_offset integer default 0
) returns table (
  id uuid, created_at timestamptz, kind text, plate text, description text,
  amount_cents integer, currency text, method text, channel text, status text,
  receipt_number text, fiscal_status text, buyer_email text, cashier_id uuid
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin','finance');
  return query
  select p.id, p.created_at,
         case when p.permit_id is not null then 'karta' else 'sesija' end,
         coalesce(v.plate, pe.plate),
         coalesce(pt.name, z.city || ' · Zona ' || z.code),
         p.amount_cents, p.currency, p.method, p.channel, p.status,
         p.receipt_number, r.fiscal_status,
         case when public.app_role() = 'admin' then u.email::text end,
         p.cashier_id
    from public.payments p
    left join public.sessions s on s.id = p.session_id
    left join public.vehicles v on v.id = s.vehicle_id
    left join public.zones z on z.id = s.zone_id
    left join public.permits pe on pe.id = p.permit_id
    left join public.permit_types pt on pt.id = pe.permit_type_id
    left join public.receipts r on r.payment_id = p.id
    left join auth.users u on u.id = p.user_id
   where p.created_at >= p_from and p.created_at < p_to
     and (p_channel is null or p.channel = p_channel)
   order by p.created_at desc
   limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end $$;

-- Brojke za pregled (admin i finansije)
create function public.staff_summary(p_from timestamptz, p_to timestamptz)
returns table (
  revenue_cents bigint, payments_count bigint, cash_cents bigint, card_cents bigint,
  active_sessions bigint, active_permits bigint
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin','finance');
  return query
  select coalesce(sum(p.amount_cents) filter (where p.status = 'succeeded'), 0)::bigint,
         (count(*) filter (where p.status = 'succeeded'))::bigint,
         coalesce(sum(p.amount_cents) filter (where p.status = 'succeeded' and p.method = 'cash'), 0)::bigint,
         coalesce(sum(p.amount_cents) filter (where p.status = 'succeeded' and p.method = 'card'), 0)::bigint,
         (select count(*) from public.sessions s where s.status = 'active' and s.end_at > now())::bigint,
         (select count(*) from public.permits pe
           where pe.status = 'active' and pe.valid_from <= now() and pe.valid_to > now())::bigint
    from public.payments p
   where p.created_at >= p_from and p.created_at < p_to;
end $$;

-- Admin: pronađi korisnika po e-mailu i postavi mu ulogu
create function public.admin_find_user(p_email text)
returns table (id uuid, email text, role text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin');
  return query
  select u.id, u.email::text, pr.role
    from auth.users u join public.profiles pr on pr.id = u.id
   where lower(u.email::text) = lower(trim(p_email));
end $$;

create function public.admin_set_role(p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role('admin');
  if p_role not in ('user','inspector','cashier','finance','admin') then raise exception 'bad_role'; end if;
  if p_user_id = auth.uid() and p_role <> 'admin' then raise exception 'cannot_demote_self'; end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  if not found then raise exception 'user_not_found'; end if;
  perform public.write_audit('set_role', 'user', p_user_id::text, jsonb_build_object('role', p_role));
end $$;

-- Admin: poništi kartu (npr. pogrešna prodaja). Označava plaćanje kao vraćeno.
-- NAPOMENA: stvarni povrat novca i fiskalni storno rješavaju se van baze.
create function public.admin_cancel_permit(p_permit_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_role('admin');
  update public.permits set status = 'cancelled' where id = p_permit_id and status = 'active';
  if not found then raise exception 'permit_not_found'; end if;
  update public.payments set status = 'refunded' where permit_id = p_permit_id;
  perform public.write_audit('cancel_permit', 'permit', p_permit_id::text,
    jsonb_build_object('reason', p_reason));
end $$;

-- Admin: obradi zahtjev za brisanje podataka (zakon o zaštiti ličnih podataka)
create function public.admin_process_deletion(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.deletion_requests;
  v_role text;
begin
  perform public.require_role('admin');
  select * into r from public.deletion_requests
   where id = p_request_id and completed_at is null for update;
  if not found or r.user_id is null then raise exception 'request_not_found'; end if;

  select pr.role into v_role from public.profiles pr where pr.id = r.user_id;
  if coalesce(v_role, 'user') <> 'user' then raise exception 'staff_account'; end if;

  if exists (select 1 from public.sessions s
              where s.user_id = r.user_id and s.status = 'active' and s.end_at > now())
     or exists (select 1 from public.permits pe
              where pe.user_id = r.user_id and pe.status = 'active' and pe.valid_to > now()) then
    raise exception 'active_items_exist';
  end if;

  update public.vehicles set plate = upper('DEL' || substr(md5(id::text), 1, 8)), label = null
   where user_id = r.user_id;
  update public.permits set plate = upper('DEL' || substr(md5(id::text), 1, 8)), holder_label = null
   where user_id = r.user_id;
  update public.deletion_requests set completed_at = now() where id = r.id;
  perform public.write_audit('process_deletion', 'deletion_request', r.id::text, '{}'::jsonb);

  -- briše nalog; profil i uređaji se brišu, a sesije i plaćanja ostaju bez veze s osobom
  delete from auth.users where id = r.user_id;
end $$;

-- ====================================================== SIGURNOST (RLS) ======
alter table public.audit_log    enable row level security;
alter table public.cash_shifts  enable row level security;
alter table public.permit_types enable row level security;
alter table public.permits      enable row level security;
alter table public.receipts     enable row level security;

-- osoblje: čitanje
create policy audit_admin_read on public.audit_log for select to authenticated
  using (public.has_role('admin'));

create policy shifts_read on public.cash_shifts for select to authenticated
  using (cashier_id = auth.uid() or public.has_role('admin','finance'));

create policy permit_types_read on public.permit_types for select to authenticated
  using (active);
create policy permit_types_admin on public.permit_types for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

create policy permits_read on public.permits for select to authenticated
  using (user_id = auth.uid() or sold_by = auth.uid() or public.has_role('admin','finance'));

create policy receipts_read on public.receipts for select to authenticated
  using (
    public.has_role('admin','finance')
    or issued_by = auth.uid()
    or exists (select 1 from public.payments p where p.id = receipts.payment_id and p.user_id = auth.uid())
  );

create policy sessions_staff_read on public.sessions for select to authenticated
  using (public.has_role('admin','finance'));
create policy payments_staff_read on public.payments for select to authenticated
  using (public.has_role('admin','finance') or cashier_id = auth.uid());

-- admin: tarife i zone (samo naziv i aktivnost; oblik zone se ne mijenja iz aplikacije)
create policy tariffs_admin on public.tariffs for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy zones_admin_read on public.zones for select to authenticated
  using (public.has_role('admin'));
create policy zones_admin_update on public.zones for update to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
create policy deletion_admin_read on public.deletion_requests for select to authenticated
  using (public.has_role('admin'));

-- dozvole na novim tabelama: prvo sve oduzmi, pa daj samo potrebno
revoke all on public.audit_log, public.cash_shifts, public.permit_types,
              public.permits, public.receipts from anon, authenticated;
grant select on public.audit_log, public.cash_shifts, public.permit_types,
                public.permits, public.receipts to authenticated;
grant insert, update, delete on public.permit_types to authenticated;   -- RLS: samo admin
grant insert, update, delete on public.tariffs to authenticated;        -- RLS: samo admin
grant update (name, active) on public.zones to authenticated;           -- RLS: samo admin

-- dozvole na funkcijama: sve ostalo je zatvoreno
revoke all on function
  public.app_role(), public.has_role(variadic text[]), public.require_role(variadic text[]),
  public.normalize_plate_text(text), public.next_receipt_number(),
  public.permit_end(timestamptz, text, integer), public.audit_immutable(),
  public.write_audit(text, text, text, jsonb), public.make_receipt(),
  public.buy_permit(uuid, uuid, text, text, timestamptz),
  public.open_shift(integer), public.close_shift(integer, text),
  public.sell_permit_counter(uuid, text, text, text, text, timestamptz),
  public.check_plate(text, uuid),
  public.staff_payments(timestamptz, timestamptz, text, integer, integer),
  public.staff_summary(timestamptz, timestamptz),
  public.admin_find_user(text), public.admin_set_role(uuid, text),
  public.admin_cancel_permit(uuid, text), public.admin_process_deletion(uuid)
from public, anon, authenticated;

-- pomoćne funkcije koje koriste pravila sigurnosti (RLS) moraju biti dostupne prijavljenima
grant execute on function public.app_role(), public.has_role(variadic text[]) to authenticated;

grant execute on function
  public.buy_permit(uuid, uuid, text, text, timestamptz),
  public.open_shift(integer), public.close_shift(integer, text),
  public.sell_permit_counter(uuid, text, text, text, text, timestamptz),
  public.check_plate(text, uuid),
  public.staff_payments(timestamptz, timestamptz, text, integer, integer),
  public.staff_summary(timestamptz, timestamptz),
  public.admin_find_user(text), public.admin_set_role(uuid, text),
  public.admin_cancel_permit(uuid, text), public.admin_process_deletion(uuid)
to authenticated;
