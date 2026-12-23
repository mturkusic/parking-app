-- Testovi za 003_phase3_screens.sql. Pokreću se POSLIJE phase1_test.sql (koristi njegove korisnike i podatke
-- i pomoćne funkcije t.eq / t.err / t.rows). Uloge: A vozač, B blagajnik, C kontrolor, D finansije, E admin.
\set ON_ERROR_STOP off
\set QUIET on
set client_min_messages = notice;
reset role;

\echo
\echo '=== 003: zabranjeno ulogama bez prava'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
select t.err('vozac: admin_list_staff', $q$select * from public.admin_list_staff()$q$, 'forbidden');
select t.err('vozac: staff_shifts', $q$select * from public.staff_shifts(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('vozac: staff_permits', $q$select * from public.staff_permits()$q$, 'forbidden');
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.err('blagajnik: admin_list_staff', $q$select * from public.admin_list_staff()$q$, 'forbidden');
select t.err('blagajnik: staff_shifts', $q$select * from public.staff_shifts(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('blagajnik: staff_permits', $q$select * from public.staff_permits()$q$, 'forbidden');
select t.err('blagajnik ne moze dodati vrstu karte', $q$insert into public.permit_types(name,kind,period_unit,period_count,city,price_cents) values ('Hack','daily','day',1,'Tuzla',0)$q$, 'row-level security');
reset role; set role authenticated; set test.uid='33333333-3333-3333-3333-333333333333';
select t.err('kontrolor: staff_permits', $q$select * from public.staff_permits()$q$, 'forbidden');
select t.err('kontrolor: admin_list_staff', $q$select * from public.admin_list_staff()$q$, 'forbidden');

\echo
\echo '=== 003: finansije'
reset role; set role authenticated; set test.uid='44444444-4444-4444-4444-444444444444';
select t.err('finansije: admin_list_staff', $q$select * from public.admin_list_staff()$q$, 'forbidden');
select t.eq('finansije vide 4 karte', (select count(*)::text from public.staff_permits()), '4');
select t.eq('filter aktivne = 3', (select count(*)::text from public.staff_permits(null, 'active')), '3');
select t.eq('filter ponistene = 1', (select count(*)::text from public.staff_permits(null, 'cancelled')), '1');
select t.eq('pretraga po tablici s crticom (prefiks SA-123 = SA123)', (select count(*)::text from public.staff_permits('sa-123')), '1');
select t.eq('nepoznata tablica = 0', (select count(*)::text from public.staff_permits('ZZZ999')), '0');
select t.eq('finansije ne vide e-mail kupca karte', (select count(buyer_email)::text from public.staff_permits()), '0');
select t.err('losa vrijednost statusa', $q$select * from public.staff_permits(null, 'nesto')$q$, 'bad_status');
select t.eq('smjene: 1 zatvorena smjena, razlika 0',
  (select count(*)::text || '/' || max(difference_cents)::text from public.staff_shifts(now()-interval '1 day', now()+interval '1 day')), '1/0');
select t.eq('smjene: e-mail blagajnika', (select cashier_email from public.staff_shifts(now()-interval '1 day', now()+interval '1 day') limit 1), 'b@x.ba');
select t.rows('finansije ne mogu mijenjati tarife (RLS: 0 redova)', 'update public.tariffs set price_cents = 1', 0);

\echo
\echo '=== 003: admin'
reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.eq('popis osoblja: 4 osobe (blagajnik, kontrolor, finansije, admin)', (select count(*)::text from public.admin_list_staff()), '4');
select t.eq('popis osoblja ne sadrzi vozace', (select count(*)::text from public.admin_list_staff() where role = 'user'), '0');
select t.eq('admin vidi e-mail kupca karte (1 karta iz aplikacije)', (select count(buyer_email)::text from public.staff_permits()), '1');
select t.rows('admin dodaje vrstu karte', $q$insert into public.permit_types(name,kind,period_unit,period_count,city,price_cents) values ('Polugodisnja','monthly','month',6,'Tuzla',20000)$q$, 1);
select t.err('ista vrsta (grad + naziv) dvaput odbijena', $q$insert into public.permit_types(name,kind,period_unit,period_count,city,price_cents) values ('Polugodisnja','monthly','month',6,'Tuzla',1)$q$, 'duplicate key');
select t.err('negativna cijena odbijena', $q$update public.permit_types set price_cents = -5 where name = 'Polugodisnja'$q$, 'check constraint');
select t.rows('admin mijenja cijenu vrste karte', $q$update public.permit_types set price_cents = 21000 where name = 'Polugodisnja'$q$, 1);
select t.rows('izmjena bez promjene vrijednosti (4 tarife)', $q$update public.tariffs set price_cents = price_cents$q$, 4);

\echo
\echo '=== 003: evidencija promjena cjenovnika'
reset role;
select t.eq('evidencija: dodavanje vrste karte', (select count(*)::text from public.audit_log where action = 'catalog_insert' and entity = 'permit_types' and details->'new'->>'name' = 'Polugodisnja'), '1');
select t.eq('evidencija: izmjena cijene pamti staru i novu',
  (select (details->'old'->>'price_cents') || '>' || (details->'new'->>'price_cents') from public.audit_log
    where action = 'catalog_update' and entity = 'permit_types' and details->'new'->>'name' = 'Polugodisnja' order by id desc limit 1), '20000>21000');
select t.eq('evidencija pamti ko je mijenjao (admin)', (select actor_role from public.audit_log where action = 'catalog_insert' and entity = 'permit_types' and details->'new'->>'name' = 'Polugodisnja'), 'admin');
select t.eq('evidencija: izmjena tarife iz Faze 1 (cijena 150)', (select count(*)::text from public.audit_log where action = 'catalog_update' and entity = 'tariffs' and details->'new'->>'price_cents' = '150'), '1');
select t.eq('evidencija zone ne sadrzi geometriju', (select count(*)::text from public.audit_log where entity = 'zones' and details->'new' ? 'geom'), '0');
select t.eq('izmjena zone je zabiljezena', (select count(*)::text from public.audit_log where entity = 'zones' and action = 'catalog_update'), '1');
select t.eq('izmjena bez promjene vrijednosti ne pravi zapis', (select count(*)::text from public.audit_log where entity = 'tariffs' and details->'old'->>'price_cents' = details->'new'->>'price_cents'), '0');
