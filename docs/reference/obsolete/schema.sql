-- Šema za klon parking aplikacije (vlastiti Postgres + PostGIS)
-- Novac: cijeli iznosi u feninzima (1 KM = 100), valuta BAM. Vrijeme: timestamptz (UTC).
-- Pristup: provjera vlasnika u svakom upitu (user_id iz JWT-a), bez RLS.

create extension if not exists postgis;
create extension if not exists btree_gist;
create extension if not exists citext;

create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  password_hash text not null,
  email_verified_at timestamptz,
  role text not null default 'user' check (role in ('user','inspector','admin')),
  language text not null default 'bs' check (language in ('bs','en')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on refresh_tokens (user_id);

create table devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  platform text not null check (platform in ('android','ios')),
  push_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on devices (user_id);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  plate text not null,                -- normalizirano: velika slova, bez razmaka
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plate_format check (plate ~ '^[A-Z0-9-]{3,12}$'),
  unique (user_id, plate)
);
create index on vehicles (user_id);
create index on vehicles (plate);

create table zones (
  id uuid primary key default gen_random_uuid(),
  city text not null,
  name text not null,
  geom geography(MultiPolygon, 4326) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city, name)
);
create index zones_geom_idx on zones using gist (geom);
create index on zones (city);

create table tariffs (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references zones(id) on delete cascade,
  name text not null,                 -- npr. '1 sat', '2 sata', 'Cijeli dan'
  duration_minutes integer not null check (duration_minutes > 0),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'BAM',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zone_id, duration_minutes)
);
create index on tariffs (zone_id);

create table payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_token text not null,       -- samo token procesora, nikad broj kartice
  brand text,
  last4 text check (last4 ~ '^[0-9]{4}$'),
  exp_month integer check (exp_month between 1 and 12),
  exp_year integer,
  created_at timestamptz not null default now(),
  unique (provider, provider_token)
);
create index on payment_methods (user_id);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete restrict,
  vehicle_id uuid not null references vehicles(id) on delete restrict,
  zone_id uuid not null references zones(id) on delete restrict,
  tariff_id uuid not null references tariffs(id) on delete restrict,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending','active','expired','failed','cancelled')),
  total_cents integer not null default 0 check (total_cents >= 0),
  currency text not null default 'BAM',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_time_valid check (end_at > start_at),
  -- isto vozilo ne može imati dvije aktivne sesije koje se preklapaju
  constraint no_overlap_active exclude using gist (
    vehicle_id with =,
    tstzrange(start_at, end_at) with &&
  ) where (status in ('pending','active'))
);
create index on sessions (user_id, start_at desc);
create index on sessions (vehicle_id, status);
create index on sessions (zone_id);
create index on sessions (status, end_at);

create table payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete restrict,
  user_id uuid not null references users(id) on delete restrict,
  payment_method_id uuid references payment_methods(id) on delete set null,
  provider text not null,
  provider_ref text,
  idempotency_key text not null unique,   -- klijent šalje, sprječava dupli start
  kind text not null default 'start' check (kind in ('start','extend')),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'BAM',
  status text not null default 'pending'
    check (status in ('pending','succeeded','failed','refunded')),
  receipt_number text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index on payments (session_id);
create index on payments (user_id, created_at desc);

-- webhook događaji procesora: obrađuju se jednom (isti događaj stiže više puta)
create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  session_id uuid references sessions(id) on delete cascade,
  kind text not null check (kind in ('expiring','expired','payment_failed')),
  send_at timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (session_id, kind)
);
create index on notifications (send_at) where sent_at is null;

create table deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);
