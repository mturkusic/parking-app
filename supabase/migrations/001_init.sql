-- ============================================================================
-- Parking aplikacija: početna šema za Supabase
-- Zalijepi cijeli fajl u Supabase -> SQL Editor -> Run (jednom).
-- Prije toga u Database -> Extensions uključi: postgis, btree_gist.
-- Novac: cijeli iznosi u feninzima (100 = 1 KM). Vrijeme: timestamptz (UTC).
-- Prijavu radi Supabase Auth (tabela auth.users), pa ovdje nema lozinki.
-- PLAĆANJE JE LAŽNO ("fake") dok ne izabereš platni procesor.
-- ============================================================================

-- PostGIS ide u šemu "extensions" (tako ga Supabase instalira). Funkcije za zone je zato imaju u search_path-u.
create extension if not exists postgis with schema extensions;
create extension if not exists btree_gist;
create extension if not exists citext;

-- ---------------------------------------------------------------- profili --
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','inspector','admin')),
  language text not null default 'bs' check (language in ('bs','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------- uređaji/push --
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android','ios')),
  push_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.devices (user_id);

-- ------------------------------------------------------------------ vozila --
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plate text not null,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plate_format check (plate ~ '^[A-Z0-9-]{3,12}$'),
  unique (user_id, plate)
);
create index on public.vehicles (user_id);
create index on public.vehicles (plate);

-- tablica se uvijek sprema velikim slovima i bez razmaka
create function public.normalize_plate() returns trigger
language plpgsql as $$
begin
  new.plate := upper(regexp_replace(new.plate, '\s+', '', 'g'));
  new.updated_at := now();
  return new;
end $$;

create trigger vehicles_normalize
  before insert or update on public.vehicles
  for each row execute function public.normalize_plate();

-- ------------------------------------------------------------ zone i tarife --
create table public.zones (
  id uuid primary key default gen_random_uuid(),
  city text not null,
  code text not null,                 -- oznaka na karti: A, B, C...
  name text not null,
  geom geography(MultiPolygon, 4326) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city, code)
);
create index zones_geom_idx on public.zones using gist (geom);

create table public.tariffs (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.zones(id) on delete cascade,
  name text not null,                 -- '1 sat', '2 sata', 'Cijeli dan'
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'BAM',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (zone_id, duration_minutes)
);
create index on public.tariffs (zone_id);

-- ------------------------------------------------------------------ sesije --
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  zone_id uuid not null references public.zones(id) on delete restrict,
  tariff_id uuid not null references public.tariffs(id) on delete restrict,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'active'
    check (status in ('pending','active','failed','cancelled')),
  total_cents integer not null default 0 check (total_cents >= 0),
  currency text not null default 'BAM',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_time_valid check (end_at > start_at),
  -- isto vozilo ne može imati dvije sesije koje se preklapaju
  constraint no_overlap_active exclude using gist (
    vehicle_id with =,
    tstzrange(start_at, end_at) with &&
  ) where (status in ('pending','active'))
);
create index on public.sessions (user_id, start_at desc);
create index on public.sessions (vehicle_id, status);
create index on public.sessions (zone_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null,                  -- 'fake' dok nema pravog procesora
  provider_ref text,
  idempotency_key text not null,           -- klijent šalje; sprječava dupli start
  kind text not null default 'start' check (kind in ('start','extend')),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'BAM',
  status text not null default 'succeeded'
    check (status in ('pending','succeeded','failed','refunded')),
  receipt_number text unique,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index on public.payments (session_id);
create index on public.payments (user_id, created_at desc);

create sequence public.receipt_seq;

create table public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);

-- ================================================================ FUNKCIJE ==
-- Sve funkcije ispod rade s ovlastima vlasnika (security definer) i uvijek
-- provjeravaju auth.uid(). Klijent ne može direktno pisati u sessions/payments.

-- Sve zone s tarifama i GeoJSON-om za kartu
create function public.list_zones()
returns table (
  id uuid, city text, code text, name text,
  geojson jsonb, center_lat double precision, center_lng double precision,
  tariffs jsonb
)
language sql stable security definer set search_path = public, extensions as $$
  select z.id, z.city, z.code, z.name,
         st_asgeojson(z.geom::geometry)::jsonb,
         st_y(st_centroid(z.geom::geometry)),
         st_x(st_centroid(z.geom::geometry)),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', t.id, 'name', t.name,
                    'duration_minutes', t.duration_minutes,
                    'price_cents', t.price_cents, 'currency', t.currency)
                  order by t.duration_minutes)
           from public.tariffs t where t.zone_id = z.id and t.active
         ), '[]'::jsonb)
  from public.zones z
  where z.active and auth.uid() is not null
  order by z.city, z.code;
$$;

-- U kojoj sam zoni (tolerancija 15 m zbog neprecizne lokacije)
create function public.locate_zone(p_lat double precision, p_lng double precision)
returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select z.id from public.zones z
  where auth.uid() is not null and z.active
    and st_dwithin(z.geom, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, 15)
  order by st_distance(z.geom, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography)
  limit 1;
$$;

-- Moje sesije; status "expired" se računa po vremenu (nema posla u pozadini)
create function public.my_sessions()
returns table (
  id uuid, status text, start_at timestamptz, end_at timestamptz,
  total_cents integer, currency text,
  plate text, zone_id uuid, zone_city text, zone_code text, zone_name text,
  receipt_number text
)
language sql stable security definer set search_path = public as $$
  select s.id,
         case when s.status = 'active' and s.end_at <= now() then 'expired' else s.status end,
         s.start_at, s.end_at, s.total_cents, s.currency,
         v.plate, z.id, z.city, z.code, z.name,
         (select p.receipt_number from public.payments p
           where p.session_id = s.id and p.kind = 'start' limit 1)
  from public.sessions s
  join public.vehicles v on v.id = s.vehicle_id
  join public.zones z on z.id = s.zone_id
  where s.user_id = auth.uid()
  order by s.start_at desc
  limit 200;
$$;

-- Start sesije (LAŽNO PLAĆANJE). Ista idempotency_key = ista sesija, bez duple naplate.
create function public.start_session(
  p_vehicle_id uuid, p_tariff_id uuid, p_idempotency_key text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  t public.tariffs;
  sid uuid;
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

  begin
    insert into public.sessions (user_id, vehicle_id, zone_id, tariff_id,
                                 start_at, end_at, status, total_cents, currency)
    values (uid, p_vehicle_id, t.zone_id, t.id,
            now(), now() + make_interval(mins => t.duration_minutes),
            'active', t.price_cents, t.currency)
    returning id into sid;
  exception when exclusion_violation then
    raise exception 'vehicle_already_parked';
  end;

  insert into public.payments (session_id, user_id, provider, provider_ref,
                               idempotency_key, kind, amount_cents, currency,
                               status, receipt_number)
  values (sid, uid, 'fake', 'fake-' || sid, p_idempotency_key, 'start',
          t.price_cents, t.currency, 'succeeded',
          'R-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_seq')::text, 6, '0'));

  return sid;
end $$;

-- Produženje aktivne sesije (LAŽNO PLAĆANJE)
create function public.extend_session(
  p_session_id uuid, p_tariff_id uuid, p_idempotency_key text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.sessions;
  t public.tariffs;
  existing uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'bad_idempotency_key';
  end if;

  select p.session_id into existing from public.payments p
   where p.user_id = uid and p.idempotency_key = p_idempotency_key;
  if existing is not null then return existing; end if;

  select * into s from public.sessions
   where id = p_session_id and user_id = uid for update;
  if not found then raise exception 'session_not_found'; end if;
  if s.status <> 'active' or s.end_at <= now() then raise exception 'session_not_active'; end if;

  select * into t from public.tariffs
   where id = p_tariff_id and zone_id = s.zone_id and active;
  if not found then raise exception 'tariff_not_found'; end if;

  begin
    update public.sessions
       set end_at = end_at + make_interval(mins => t.duration_minutes),
           total_cents = total_cents + t.price_cents,
           updated_at = now()
     where id = s.id;
  exception when exclusion_violation then
    raise exception 'vehicle_already_parked';
  end;

  insert into public.payments (session_id, user_id, provider, provider_ref,
                               idempotency_key, kind, amount_cents, currency,
                               status, receipt_number)
  values (s.id, uid, 'fake', 'fake-' || gen_random_uuid(), p_idempotency_key, 'extend',
          t.price_cents, t.currency, 'succeeded',
          'R-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_seq')::text, 6, '0'));

  return s.id;
end $$;

-- ============================================================ SIGURNOST (RLS) ==
alter table public.profiles          enable row level security;
alter table public.devices           enable row level security;
alter table public.vehicles          enable row level security;
alter table public.zones             enable row level security;
alter table public.tariffs           enable row level security;
alter table public.sessions          enable row level security;
alter table public.payments          enable row level security;
alter table public.deletion_requests enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy devices_own on public.devices for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy vehicles_own on public.vehicles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy zones_read on public.zones for select to authenticated using (active);
create policy tariffs_read on public.tariffs for select to authenticated using (active);

create policy sessions_read_own on public.sessions for select to authenticated
  using (user_id = auth.uid());
create policy payments_read_own on public.payments for select to authenticated
  using (user_id = auth.uid());

create policy deletion_own on public.deletion_requests for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Dozvole: prvo sve oduzmi, pa daj samo ono što treba.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on public.zones, public.tariffs, public.sessions, public.payments to authenticated;
grant select on public.profiles to authenticated;
grant update (language) on public.profiles to authenticated;   -- uloga se NE može mijenjati
grant select, insert, update, delete on public.vehicles to authenticated;
grant select, insert, update, delete on public.devices to authenticated;
grant select, insert on public.deletion_requests to authenticated;

grant execute on function public.list_zones()                          to authenticated;
grant execute on function public.locate_zone(double precision, double precision) to authenticated;
grant execute on function public.my_sessions()                         to authenticated;
grant execute on function public.start_session(uuid, uuid, text)       to authenticated;
grant execute on function public.extend_session(uuid, uuid, text)      to authenticated;
