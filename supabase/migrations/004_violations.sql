-- ============================================================================
-- 004: prekršajni nalozi i kontrola (Faza 5)
-- Pokreće se jednom, poslije 003_phase3_screens.sql.
-- IZNOSI KAZNI I FORMA NALOGA NISU UGRAĐENI: vrste prekršaja i iznose unosi admin (Cjenovnik).
-- ============================================================================

-- ------------------------------------------- zajednička provjera "važi li parking" --
-- Ista pravila za check_plate i za izdavanje naloga. Bez provjere uloge, zato se ne daje klijentima.
create function public.plate_validity(p_plate text, p_zone_id uuid)
returns table (valid boolean, source text, valid_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
  z public.zones;
  until_ts timestamptz;
  src text;
begin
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

  if src is null then
    return query select false, 'none'::text, null::timestamptz;
  else
    return query select true, src, until_ts;
  end if;
end $$;

create or replace function public.check_plate(p_plate text, p_zone_id uuid)
returns table (valid boolean, source text, valid_until timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
  r record;
begin
  perform public.require_role('inspector','cashier','admin');
  if pl !~ '^[A-Z0-9]{3,12}$' then raise exception 'bad_plate'; end if;
  select * into r from public.plate_validity(pl, p_zone_id);
  perform public.write_audit('check_plate', 'plate', pl,
    jsonb_build_object('zone_id', p_zone_id, 'valid', r.valid, 'source', r.source));
  return query select r.valid, r.source, r.valid_until;
end $$;

-- ----------------------------------------------------------- vrste prekršaja --
create table public.violation_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'BAM',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- --------------------------------------------------------- prekršajni nalozi --
create sequence public.violation_seq;

create table public.violations (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,                    -- N-2026-000001
  plate text not null,
  zone_id uuid not null references public.zones(id) on delete restrict,
  type_id uuid not null references public.violation_types(id) on delete restrict,
  type_name text not null,                        -- kopija u trenutku izdavanja
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'BAM',
  note text check (note is null or length(note) <= 300),
  inspector_id uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  status text not null default 'issued' check (status in ('issued','paid','cancelled')),
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancel_reason text,
  idempotency_key text
);
create unique index violations_inspector_key on public.violations (inspector_id, idempotency_key)
  where idempotency_key is not null;
create index on public.violations (plate, issued_at desc);
create index on public.violations (status, issued_at desc);
create index on public.violations (inspector_id, issued_at desc);

-- plaćanje naloga ide kroz tabelu payments (isti računi, smjene i izvještaji)
alter table public.payments add column violation_id uuid references public.violations(id) on delete restrict;
alter table public.payments drop constraint payments_kind_check;
alter table public.payments add constraint payments_kind_check
  check (kind in ('start','extend','permit','violation'));
alter table public.payments drop constraint payments_one_target;
alter table public.payments add constraint payments_one_target
  check (num_nonnulls(session_id, permit_id, violation_id) = 1);
create unique index payments_one_per_violation on public.payments (violation_id)
  where violation_id is not null and status = 'succeeded';
create index on public.payments (violation_id);

-- ------------------------------------------------------------ pravila pristupa --
alter table public.violation_types enable row level security;
alter table public.violations      enable row level security;

create policy violation_types_read on public.violation_types for select to authenticated
  using (active);
create policy violation_types_admin on public.violation_types for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

revoke all on public.violation_types, public.violations from anon, authenticated;
grant select, insert, update, delete on public.violation_types to authenticated;   -- RLS: čitanje aktivnih, pisanje samo admin
-- violations: bez ikakvih dozvola klijentima. Sve ide kroz funkcije ispod.

create trigger violation_types_audit after insert or update or delete on public.violation_types
  for each row execute function public.audit_catalog_change();

-- ======================================================== FUNKCIJE ==============

-- Kontrolor izdaje nalog. Odbija se ako parking trenutno važi ili je nalog za istu tablicu i zonu već izdat u zadnjih 60 minuta.
create function public.issue_violation(
  p_plate text, p_zone_id uuid, p_type_id uuid, p_note text, p_idempotency_key text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pl text := public.normalize_plate_text(p_plate);
  vt public.violation_types;
  existing uuid;
  vid uuid;
  chk record;
  num text;
begin
  perform public.require_role('inspector','admin');
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'bad_idempotency_key'; end if;
  if pl !~ '^[A-Z0-9]{3,12}$' then raise exception 'bad_plate'; end if;
  if p_note is not null and length(p_note) > 300 then raise exception 'note_too_long'; end if;

  select v.id into existing from public.violations v
   where v.inspector_id = uid and v.idempotency_key = p_idempotency_key;
  if existing is not null then return existing; end if;

  perform 1 from public.zones where id = p_zone_id and active;
  if not found then raise exception 'zone_not_found'; end if;
  select * into vt from public.violation_types where id = p_type_id and active;
  if not found then raise exception 'violation_type_not_found'; end if;

  select * into chk from public.plate_validity(pl, p_zone_id);
  if chk.valid then raise exception 'plate_valid'; end if;

  if exists (select 1 from public.violations v
              where v.plate = pl and v.zone_id = p_zone_id and v.status <> 'cancelled'
                and v.issued_at > now() - interval '60 minutes') then
    raise exception 'violation_exists';
  end if;

  num := 'N-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.violation_seq')::text, 6, '0');
  begin
    insert into public.violations (number, plate, zone_id, type_id, type_name, amount_cents, currency,
                                   note, inspector_id, idempotency_key)
    values (num, pl, p_zone_id, vt.id, vt.name, vt.amount_cents, vt.currency,
            nullif(trim(p_note), ''), uid, p_idempotency_key)
    returning id into vid;
  exception when unique_violation then
    select v.id into vid from public.violations v
     where v.inspector_id = uid and v.idempotency_key = p_idempotency_key;
    if vid is null then raise; end if;
    return vid;
  end;

  perform public.write_audit('issue_violation', 'violation', vid::text,
    jsonb_build_object('number', num, 'plate', pl, 'zone_id', p_zone_id,
                       'type', vt.name, 'amount_cents', vt.amount_cents));
  return vid;
end $$;

-- Nalozi koje je izdao prijavljeni kontrolor (zadnjih 50).
create function public.my_violations()
returns table (
  id uuid, number text, plate text, zone_code text, type_name text, amount_cents integer,
  currency text, status text, issued_at timestamptz, note text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('inspector','admin');
  return query
  select v.id, v.number, v.plate, z.code, v.type_name, v.amount_cents, v.currency, v.status, v.issued_at, v.note
    from public.violations v join public.zones z on z.id = v.zone_id
   where v.inspector_id = auth.uid()
   order by v.issued_at desc limit 50;
end $$;

-- Podaci za štampu jednog naloga: admin i blagajna bilo koji, kontrolor samo svoj.
create function public.violation_print(p_violation_id uuid)
returns table (
  number text, plate text, city text, zone_code text, zone_name text, type_name text,
  amount_cents integer, currency text, note text, issued_at timestamptz,
  inspector_email text, status text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('inspector','cashier','admin');
  return query
  select v.number, v.plate, z.city, z.code, z.name, v.type_name, v.amount_cents, v.currency,
         v.note, v.issued_at, u.email::text, v.status
    from public.violations v
    join public.zones z on z.id = v.zone_id
    left join auth.users u on u.id = v.inspector_id
   where v.id = p_violation_id
     and (public.has_role('cashier','admin') or v.inspector_id = auth.uid());
end $$;

-- Blagajnik traži naloge po tablici ili broju naloga.
create function public.find_violations(p_plate text default null, p_number text default null)
returns table (
  id uuid, number text, plate text, zone_code text, type_name text, amount_cents integer,
  currency text, status text, issued_at timestamptz, note text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
  nm text := upper(trim(coalesce(p_number, '')));
begin
  perform public.require_role('cashier','admin');
  if pl = '' and nm = '' then raise exception 'search_required'; end if;
  return query
  select v.id, v.number, v.plate, z.code, v.type_name, v.amount_cents, v.currency, v.status, v.issued_at, v.note
    from public.violations v join public.zones z on z.id = v.zone_id
   where (pl = '' or v.plate = pl) and (nm = '' or v.number = nm)
   order by v.issued_at desc limit 50;
end $$;

-- Naplata naloga na blagajni (gotovina ili kartica), uz otvorenu smjenu.
create function public.pay_violation_counter(
  p_violation_id uuid, p_method text, p_idempotency_key text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  v public.violations;
  ex public.payments;
  pid uuid;
begin
  perform public.require_role('cashier','admin');
  if p_method not in ('cash','card') then raise exception 'bad_method'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'bad_idempotency_key'; end if;

  select * into ex from public.payments p where p.cashier_id = uid and p.idempotency_key = p_idempotency_key;
  if found then
    if ex.violation_id is distinct from p_violation_id then raise exception 'idempotency_conflict'; end if;
    return ex.id;
  end if;

  select id into sid from public.cash_shifts where cashier_id = uid and closed_at is null;
  if sid is null then raise exception 'no_open_shift'; end if;

  select * into v from public.violations where id = p_violation_id for update;
  if not found then raise exception 'violation_not_found'; end if;
  if v.status <> 'issued' then raise exception 'violation_not_payable'; end if;

  insert into public.payments (violation_id, user_id, provider, provider_ref, idempotency_key, kind,
                               amount_cents, currency, status, receipt_number, channel, method,
                               cashier_id, shift_id)
  values (v.id, null, 'counter', 'counter-v-' || v.id, p_idempotency_key, 'violation',
          v.amount_cents, v.currency, 'succeeded', public.next_receipt_number(), 'cashier', p_method,
          uid, sid)
  returning id into pid;

  update public.violations set status = 'paid', paid_at = now() where id = v.id;

  perform public.write_audit('pay_violation', 'violation', v.id::text,
    jsonb_build_object('number', v.number, 'method', p_method, 'amount_cents', v.amount_cents));
  return pid;
end $$;

-- Pregled svih naloga (admin i finansije).
create function public.staff_violations(
  p_from timestamptz, p_to timestamptz, p_status text default null,
  p_limit integer default 50, p_offset integer default 0
) returns table (
  id uuid, number text, plate text, zone_code text, type_name text, amount_cents integer,
  currency text, status text, issued_at timestamptz, inspector_email text, paid_at timestamptz,
  cancel_reason text, note text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin','finance');
  if p_status is not null and p_status not in ('issued','paid','cancelled') then raise exception 'bad_status'; end if;
  return query
  select v.id, v.number, v.plate, z.code, v.type_name, v.amount_cents, v.currency, v.status,
         v.issued_at, u.email::text, v.paid_at, v.cancel_reason, v.note
    from public.violations v
    join public.zones z on z.id = v.zone_id
    left join auth.users u on u.id = v.inspector_id
   where v.issued_at >= p_from and v.issued_at < p_to
     and (p_status is null or v.status = p_status)
   order by v.issued_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;

-- Poništavanje naloga (samo admin, samo neplaćenog). Plaćen nalog traži povrat izvan baze.
create function public.cancel_violation(p_violation_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.violations;
begin
  perform public.require_role('admin');
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'reason_required'; end if;
  select * into v from public.violations where id = p_violation_id for update;
  if not found then raise exception 'violation_not_found'; end if;
  if v.status = 'paid' then raise exception 'violation_paid'; end if;
  if v.status <> 'issued' then raise exception 'violation_not_cancellable'; end if;
  update public.violations
     set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
   where id = v.id;
  perform public.write_audit('cancel_violation', 'violation', v.id::text,
    jsonb_build_object('number', v.number, 'reason', trim(p_reason)));
end $$;

-- Uplate: nalozi se vide u pregledu uplata (isti potpis kao ranije).
create or replace function public.staff_payments(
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
         case when p.permit_id is not null then 'karta'
              when p.violation_id is not null then 'nalog'
              else 'sesija' end,
         coalesce(v.plate, pe.plate, vio.plate),
         coalesce(pt.name, 'Nalog ' || vio.number, z.city || ' · Zona ' || z.code),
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
    left join public.violations vio on vio.id = p.violation_id
    left join public.receipts r on r.payment_id = p.id
    left join auth.users u on u.id = p.user_id
   where p.created_at >= p_from and p.created_at < p_to
     and (p_channel is null or p.channel = p_channel)
   order by p.created_at desc
   limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0);
end $$;

-- ------------------------------------------------------------------ dozvole --
revoke all on function
  public.plate_validity(text, uuid),
  public.issue_violation(text, uuid, uuid, text, text),
  public.my_violations(),
  public.violation_print(uuid),
  public.find_violations(text, text),
  public.pay_violation_counter(uuid, text, text),
  public.staff_violations(timestamptz, timestamptz, text, integer, integer),
  public.cancel_violation(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.issue_violation(text, uuid, uuid, text, text),
  public.my_violations(),
  public.violation_print(uuid),
  public.find_violations(text, text),
  public.pay_violation_counter(uuid, text, text),
  public.staff_violations(timestamptz, timestamptz, text, integer, integer),
  public.cancel_violation(uuid, text)
to authenticated;
-- (plate_validity ostaje zatvorena: zovu je samo druge funkcije)
-- check_plate i staff_payments su zamijenjeni sa "create or replace", pa im dozvole ostaju kakve su bile.
