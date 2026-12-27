-- Testovi za 006_security_lockdown.sql. Pokreću se POSLIJE svih ostalih testova.
-- Korisnici: B blagajnik (2222...), E admin (5555...).
-- (Od migracije 007 te tabele i funkcije vec postoje; ovdje se samo vraca 'prljavo' stanje iz prave baze.)
-- Dio testa pravi stanje kakvo je u pravoj bazi (parking_lots, permit_type_zones, nove kolone zone,
-- funkcije s pravom za anon), pa tek onda ponovo pokreće migraciju 006.
\set ON_ERROR_STOP off
\set QUIET on
set client_min_messages = notice;
reset role;

\echo
\echo '=== 006: CI zastita - nijedna nova SECURITY DEFINER funkcija ne smije biti dostupna odjavljenom korisniku'
select t.eq('anon nema EXECUTE ni na jednoj SECURITY DEFINER funkciji (osim email_for_username)',
  (select coalesce(string_agg(p.proname, ','), 'nema')
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosecdef
      and p.proname <> 'email_for_username'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and has_function_privilege('anon', p.oid, 'EXECUTE')), 'nema');

\echo '=== 006: stanje kakvo je u pravoj bazi (Gemini izmjene izvan migracija)'
create table if not exists public.parking_lots (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.zones(id) on delete restrict,
  name text not null, address text, lat double precision, lng double precision,
  radius_m integer default 120, capacity integer, active boolean not null default true,
  created_at timestamptz not null default now());
alter table public.parking_lots enable row level security;
drop policy if exists parking_lots_read_all on public.parking_lots;
create policy parking_lots_read_all on public.parking_lots for select to public using (true);
drop policy if exists parking_lots_admin_insert on public.parking_lots;
create policy parking_lots_admin_insert on public.parking_lots for insert to authenticated with check (public.has_role('admin'));
grant all on public.parking_lots to anon, authenticated;

create table if not exists public.permit_type_zones (
  permit_type_id uuid not null references public.permit_types(id) on delete cascade,
  zone_id uuid not null references public.zones(id) on delete cascade,
  primary key (permit_type_id, zone_id));
alter table public.permit_type_zones enable row level security;
grant all on public.permit_type_zones to anon, authenticated;

alter table public.zones add column if not exists color text, add column if not exists center_lat double precision,
  add column if not exists center_lng double precision, add column if not exists radius_m integer default 500;
alter table public.zones alter column geom drop not null;
drop policy if exists zones_admin_insert on public.zones;
create policy zones_admin_insert on public.zones for insert to authenticated with check (public.has_role('admin'));

create or replace function public.email_for_username(p_username text) returns text language sql security definer
  set search_path = public as $$ select 'x@primjer.ba'::text $$;
grant execute on function public.email_for_username(text) to anon, authenticated;
create function public.admin_update_permit_stub(p_id uuid) returns void language plpgsql security definer
  set search_path = public as $$ begin perform public.require_role('admin'); end $$;
grant execute on function public.admin_update_permit_stub(uuid) to anon, authenticated;
create function public.zz_trigger_stub() returns trigger language plpgsql security definer
  set search_path = public as $$ begin return new; end $$;
grant execute on function public.zz_trigger_stub() to anon, authenticated;

select t.eq('prije migracije: anon ima EXECUTE na funkciji (stanje iz prave baze)',
  has_function_privilege('anon', 'public.admin_update_permit_stub(uuid)', 'EXECUTE')::text, 'true');
select t.eq('prije migracije: anon ima pravo TRUNCATE na parking_lots',
  has_table_privilege('anon', 'public.parking_lots', 'TRUNCATE')::text, 'true');

\echo '=== 006: pokretanje migracije (drugi put, mora proci bez greske)'
\ir ../migrations/006_security_lockdown.sql

\echo '=== 006: funkcije'
select t.eq('anon vise nema EXECUTE na admin funkciji',
  has_function_privilege('anon', 'public.admin_update_permit_stub(uuid)', 'EXECUTE')::text, 'false');
select t.eq('authenticated i dalje ima EXECUTE (rade funkcije koje provjeravaju ulogu)',
  has_function_privilege('authenticated', 'public.admin_update_permit_stub(uuid)', 'EXECUTE')::text, 'true');
select t.eq('anon nema EXECUTE na staff_shifts', has_function_privilege('anon', 'public.staff_shifts(timestamptz,timestamptz)', 'EXECUTE')::text, 'false');
select t.eq('authenticated ima EXECUTE na staff_shifts', has_function_privilege('authenticated', 'public.staff_shifts(timestamptz,timestamptz)', 'EXECUTE')::text, 'true');
select t.eq('authenticated ima EXECUTE na buy_permit', has_function_privilege('authenticated', 'public.buy_permit(uuid,uuid,text,text,timestamptz)', 'EXECUTE')::text, 'true');
select t.eq('authenticated ima EXECUTE na has_role', has_function_privilege('authenticated', 'public.has_role(text[])', 'EXECUTE')::text, 'true');
select t.eq('pomocne funkcije ostaju zatvorene (write_audit)', has_function_privilege('authenticated', 'public.write_audit(text,text,text,jsonb)', 'EXECUTE')::text, 'false');
select t.eq('trigger funkcija vise nije dostupna nikome od klijenata',
  (has_function_privilege('anon', 'public.zz_trigger_stub()', 'EXECUTE') or has_function_privilege('authenticated', 'public.zz_trigger_stub()', 'EXECUTE'))::text, 'false');
select t.eq('email_for_username je NAMJERNO ostala netaknuta (odluka o prijavi korisnickim imenom je posebna)',
  has_function_privilege('anon', 'public.email_for_username(text)', 'EXECUTE')::text, 'true');

\echo '=== 006: tabele'
select t.eq('anon nema pravo TRUNCATE na parking_lots', has_table_privilege('anon', 'public.parking_lots', 'TRUNCATE')::text, 'false');
select t.eq('authenticated nema pravo TRUNCATE na parking_lots', has_table_privilege('authenticated', 'public.parking_lots', 'TRUNCATE')::text, 'false');
select t.eq('authenticated nema TRIGGER/REFERENCES ni na zones',
  (has_table_privilege('authenticated', 'public.zones', 'TRIGGER') or has_table_privilege('authenticated', 'public.zones', 'REFERENCES'))::text, 'false');
select t.eq('authenticated i dalje moze INSERT u parking_lots (RLS odlucuje ko)', has_table_privilege('authenticated', 'public.parking_lots', 'INSERT')::text, 'true');
select t.eq('authenticated i dalje cita payments', has_table_privilege('authenticated', 'public.payments', 'SELECT')::text, 'true');
select t.eq('anon nema SELECT na payments', has_table_privilege('anon', 'public.payments', 'SELECT')::text, 'false');

set role anon;
select t.err('anon ne cita parking_lots', $q$select * from public.parking_lots$q$, 'permission denied');
select t.err('anon ne pise u parking_lots', $q$insert into public.parking_lots (zone_id, name) select id, 'x' from public.zones limit 1$q$, 'permission denied');
select t.err('anon ne cita permit_type_zones', $q$select * from public.permit_type_zones$q$, 'permission denied');
reset role;

\echo '=== 006: permit_type_zones (cita svako prijavljen, pise samo admin)'
set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.rows('admin dodaje zone vrsti karte',
  $q$insert into public.permit_type_zones select (select id from public.permit_types order by created_at limit 1), id from public.zones limit 1$q$, 1);
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.err('blagajnik ne dodaje zone vrsti karte',
  $q$insert into public.permit_type_zones select (select id from public.permit_types order by created_at limit 1), id from public.zones offset 1 limit 1$q$, 'row-level security');
select t.eq('blagajnik cita zone vrste karte', (select count(*)::text from public.permit_type_zones), '1');
select t.rows('blagajnik ne brise zone vrste karte (RLS: 0 redova)', $q$delete from public.permit_type_zones$q$, 0);
reset role;

\echo '=== 006: zones (boja, srediste, radijus, nove zone - samo admin)'
set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.rows('admin dodaje zonu s bojom i sredistem',
  $q$insert into public.zones (city, code, name, color, center_lat, center_lng, radius_m, active) values ('Tuzla', 'Z1', 'Test zona', '#c9642f', 44.54, 18.67, 300, true)$q$, 1);
select t.rows('admin mijenja boju i radijus', $q$update public.zones set color = '#000000', radius_m = 450 where code = 'Z1'$q$, 1);
select t.eq('izmjena je sacuvana', (select color || '/' || radius_m from public.zones where code = 'Z1'), '#000000/450');
select t.err('admin i dalje ne mijenja id zone', $q$update public.zones set id = gen_random_uuid() where code = 'Z1'$q$, 'permission denied');
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.err('blagajnik ne dodaje zone', $q$insert into public.zones (city, code, name, color) values ('Tuzla', 'Z2', 'Nije', '#fff')$q$, 'row-level security');
select t.rows('blagajnik ne mijenja boju zone (RLS: 0 redova)', $q$update public.zones set color = '#111111' where code = 'Z1'$q$, 0);
reset role;

\echo '=== 006: ponovno pokretanje (idempotentnost)'
\ir ../migrations/006_security_lockdown.sql
select t.eq('poslije drugog pokretanja anon i dalje nema EXECUTE',
  has_function_privilege('anon', 'public.admin_update_permit_stub(uuid)', 'EXECUTE')::text, 'false');
select t.eq('poslije drugog pokretanja admin i dalje dodaje zone (pravo ostalo)',
  has_column_privilege('authenticated', 'public.zones', 'color', 'INSERT')::text, 'true');
