-- Zamjena za dijelove Supabasea koji ne postoje u običnom Postgresu (samo za LOKALNE testove).
-- U pravom Supabaseu ovo NE pokretati.
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz not null default now());
-- u testovima se "prijavljeni korisnik" postavlja sa: set test.uid = '<uuid>';
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
-- PostGIS nije potreban za testove prava i novca; tipovi i funkcije su zamjene (zone na karti se NE testiraju ovdje)
create domain geometry as text; create domain geography as text;
create function st_multi(text) returns text language sql as $$ select $1 $$;
create function st_geomfromtext(text,int) returns text language sql as $$ select $1 $$;
create function st_asgeojson(text) returns text language sql as $$ select '{"type":"MultiPolygon","coordinates":[]}' $$;
create function st_centroid(text) returns text language sql as $$ select $1 $$;
create function st_y(text) returns double precision language sql as $$ select 44.5380::double precision $$;
create function st_x(text) returns double precision language sql as $$ select 18.6730::double precision $$;
create function st_setsrid(text,int) returns text language sql as $$ select $1 $$;
create function st_makepoint(double precision,double precision) returns text language sql as $$ select 'pt' $$;
create function st_dwithin(text,text,int) returns boolean language sql as $$ select true $$;
create function st_distance(text,text) returns double precision language sql as $$ select 0::double precision $$;
