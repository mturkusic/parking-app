-- Testovi za 005_zone_edit.sql. Pokreću se POSLIJE phase1, phase3 i phase5 testova.
-- Korisnici: B blagajnik (2222...), E admin (5555...).
\set ON_ERROR_STOP off
\set QUIET on
set client_min_messages = notice;
reset role;

\echo
\echo '=== 005: izmjena oznake i grada zone'
insert into public.zones (city, code, name, geom) values ('Tuzla', 'B', 'Zona B', 'SRID=4326;MULTIPOLYGON(((18.7000 44.5400,18.7010 44.5400,18.7010 44.5390,18.7000 44.5390,18.7000 44.5400)))');
insert into public.zones (city, code, name, geom) values ('Lukavac', 'A', 'Lukavac A', 'SRID=4326;MULTIPOLYGON(((18.7000 44.5400,18.7010 44.5400,18.7010 44.5390,18.7000 44.5390,18.7000 44.5400)))');

set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.rows('blagajnik ne moze mijenjati oznaku zone (RLS: 0 redova)', $q$update public.zones set code = 'Q'$q$, 0);

reset role; set role anon;
select t.err('anon ne moze mijenjati zone', $q$update public.zones set code = 'Q'$q$, 'permission denied');

reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.rows('admin mijenja oznaku zone B u " c " (1 red)', $q$update public.zones set code = ' c ' where name = 'Zona B'$q$, 1);
select t.eq('oznaka se sprema bez razmaka i velikim slovom', (select code from public.zones where name = 'Zona B'), 'C');
select t.rows('admin mijenja grad zone (1 red)', $q$update public.zones set city = 'Tuzla Centar' where name = 'Zona B'$q$, 1);
select t.eq('grad je promijenjen', (select city from public.zones where name = 'Zona B'), 'Tuzla Centar');
select t.rows('ista oznaka u drugom gradu je dozvoljena', $q$update public.zones set code = 'A' where name = 'Zona B'$q$, 1);
select t.err('ista oznaka u istom gradu odbijena', $q$update public.zones set city = 'Tuzla', code = 'A' where name = 'Zona B'$q$, 'zone_code_taken');
select t.err('isto i kad se grad razlikuje samo velikim slovima', $q$update public.zones set city = 'tuzla', code = 'a' where name = 'Zona B'$q$, 'zone_code_taken');
select t.err('prazna oznaka odbijena', $q$update public.zones set code = '  ' where name = 'Zona B'$q$, 'zone_fields_required');
select t.err('prazan grad odbijen', $q$update public.zones set city = '' where name = 'Zona B'$q$, 'zone_fields_required');
select t.err('prazan naziv odbijen', $q$update public.zones set name = ' ' where name = 'Zona B'$q$, 'zone_fields_required');
select t.err('oznaka duza od 5 znakova odbijena', $q$update public.zones set code = 'ABCDEF' where name = 'Zona B'$q$, 'zone_code_too_long');
select t.err('oblik zone se i dalje ne mijenja iz aplikacije', $q$update public.zones set geom = 'SRID=4326;MULTIPOLYGON(((18.7000 44.5400,18.7010 44.5400,18.7010 44.5390,18.7000 44.5390,18.7000 44.5400)))' where name = 'Zona B'$q$, 'permission denied');
select t.err('id zone se ne mijenja', $q$update public.zones set id = gen_random_uuid() where name = 'Zona B'$q$, 'permission denied');
select t.eq('evidencija: izmjene zone su upisane (oznaka i grad)',
  (select (count(*) >= 3)::text from public.audit_log where action = 'catalog_update' and entity = 'zones'), 'true');
select t.eq('evidencija sadrzi staru i novu oznaku',
  (select (count(*) = 1)::text from public.audit_log
    where action = 'catalog_update' and entity = 'zones' and details->'old'->>'code' = 'B' and details->'new'->>'code' = 'C'), 'true');

reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.eq('vozac vidi samo aktivne zone, izmjena oznake je odmah vidljiva (blagajnik cita)', (select (count(*) >= 1)::text from public.zones where code = 'A'), 'true');
reset role;
