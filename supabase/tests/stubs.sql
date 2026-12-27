-- Zamjena za dijelove Supabasea koji ne postoje u običnom Postgresu (samo za LOKALNE testove).
-- U pravom Supabaseu ovo NE pokretati.
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz not null default now());
-- u testovima se "prijavljeni korisnik" postavlja sa: set test.uid = '<uuid>';
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
