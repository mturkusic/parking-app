\set ON_ERROR_STOP off
\set QUIET on
set client_min_messages = notice;

-- pomoćne funkcije za testove (rade s ovlastima pozivaoca, pa testiraju prava)
create schema t;
grant usage on schema t to anon, authenticated;
create function t.err(label text, q text, expect text) returns void language plpgsql as $$
declare m text;
begin
  begin execute q; m := 'NO ERROR';
  exception when others then m := sqlerrm; end;
  if m like '%' || expect || '%' then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (ocekivano "%", dobijeno "%")', label, expect, m; end if;
end $$;
create function t.eq(label text, actual text, expected text) returns void language plpgsql as $$
begin
  if actual is not distinct from expected then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (ocekivano "%", dobijeno "%")', label, expected, actual; end if;
end $$;
create function t.rows(label text, q text, expected int) returns void language plpgsql as $$
declare n int;
begin
  execute q; get diagnostics n = row_count;
  if n = expected then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (ocekivano % redova, promijenjeno %)', label, expected, n; end if;
exception when others then raise notice 'FAIL  % (greska: %)', label, sqlerrm;
end $$;
grant execute on all functions in schema t to anon, authenticated;

-- korisnici: A vozač, B blagajnik, C kontrolor, D finansije, E admin, F vozač (brisanje)
insert into auth.users(id,email) values
 ('11111111-1111-1111-1111-111111111111','a@x.ba'),
 ('22222222-2222-2222-2222-222222222222','b@x.ba'),
 ('33333333-3333-3333-3333-333333333333','c@x.ba'),
 ('44444444-4444-4444-4444-444444444444','d@x.ba'),
 ('55555555-5555-5555-5555-555555555555','e@x.ba'),
 ('66666666-6666-6666-6666-666666666666','f@x.ba');
update public.profiles set role='cashier'   where id='22222222-2222-2222-2222-222222222222';
update public.profiles set role='inspector' where id='33333333-3333-3333-3333-333333333333';
update public.profiles set role='finance'   where id='44444444-4444-4444-4444-444444444444';
update public.profiles set role='admin'     where id='55555555-5555-5555-5555-555555555555';
select set_config('t.zone',  (select id::text from public.zones limit 1), false);
select set_config('t.tar60', (select id::text from public.tariffs where duration_minutes=60), false);
select set_config('t.pm',    (select id::text from public.permit_types where kind='monthly'), false);
select set_config('t.pd',    (select id::text from public.permit_types where kind='daily'), false);
select set_config('t.py',    (select id::text from public.permit_types where kind='yearly'), false);
select 'USLOV: ' || count(*) || ' vrste karata, ' || (select count(*) from public.profiles) || ' profila' from public.permit_types;

-- ================================================================ A: VOZAC
\echo
\echo '=== A (vozac)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.vehicles(plate) values ('a12-b 345');
select t.eq('tablica vozila se normalizuje (bez crtica i razmaka)', (select plate from public.vehicles), 'A12B345');
select set_config('t.vehA', (select id::text from public.vehicles), false);
select t.eq('stara funkcija start_session i dalje radi',
  (select (public.start_session(current_setting('t.vehA')::uuid, current_setting('t.tar60')::uuid, 'keyA-sess-1') is not null)::text), 'true');
select set_config('t.permA', public.buy_permit(current_setting('t.pm')::uuid, current_setting('t.vehA')::uuid, 'keyA-perm-1')::text, false);
select t.eq('kupovina mjesecne karte', (current_setting('t.permA') is not null)::text, 'true');
select t.eq('isti kljuc = ista karta, bez dvostruke naplate',
  public.buy_permit(current_setting('t.pm')::uuid, current_setting('t.vehA')::uuid, 'keyA-perm-1')::text, current_setting('t.permA'));
select t.err('druga mjesecna karta u isto vrijeme odbijena',
  $q$select public.buy_permit(current_setting('t.pm')::uuid, current_setting('t.vehA')::uuid, 'keyA-perm-2')$q$, 'permit_overlap');
select t.err('karta za tudje vozilo odbijena',
  $q$select public.buy_permit(current_setting('t.pm')::uuid, '00000000-0000-0000-0000-000000000000', 'keyA-perm-3')$q$, 'vehicle_not_found');
select t.err('pocetak karte u proslosti odbijen',
  $q$select public.buy_permit(current_setting('t.pd')::uuid, current_setting('t.vehA')::uuid, 'keyA-perm-4', 'app', now() - interval '2 days')$q$, 'bad_start');
select t.err('los kanal odbijen',
  $q$select public.buy_permit(current_setting('t.pd')::uuid, current_setting('t.vehA')::uuid, 'keyA-perm-5', 'cashier')$q$, 'bad_channel');
select t.eq('A vidi svoje 2 uplate', (select count(*)::text from public.payments), '2');
select t.eq('A vidi svoja 2 racuna', (select count(*)::text from public.receipts), '2');
select t.eq('A vidi svoju kartu', (select count(*)::text from public.permits), '1');
select t.eq('A ne vidi evidenciju radnji', (select count(*)::text from public.audit_log), '0');
select t.err('A ne moze staff_payments', $q$select * from public.staff_payments(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('A ne moze staff_summary', $q$select * from public.staff_summary(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('A ne moze otvoriti smjenu', $q$select public.open_shift(0)$q$, 'forbidden');
select t.err('A ne moze provjeravati tablice', $q$select * from public.check_plate('A12B345', current_setting('t.zone')::uuid)$q$, 'forbidden');
select t.err('A ne moze mijenjati uloge', $q$select public.admin_set_role('11111111-1111-1111-1111-111111111111','admin')$q$, 'forbidden');
select t.err('A ne moze sam sebi postaviti ulogu direktno', $q$update public.profiles set role='admin'$q$, 'permission denied');
select t.err('A ne moze pisati u permits', $q$insert into public.permits(permit_type_id,plate,city,valid_from,valid_to,sold_channel,price_cents) values (current_setting('t.pm')::uuid,'HACK123','Tuzla',now(),now()+interval '1 day','app',0)$q$, 'permission denied');
select t.err('A ne moze mijenjati placanja', $q$update public.payments set amount_cents=0$q$, 'permission denied');
select t.err('A ne moze mijenjati racune', $q$update public.receipts set fiscal_status='fiscalized'$q$, 'permission denied');
select t.rows('A ne moze mijenjati cijene (RLS: 0 redova)', 'update public.tariffs set price_cents = 1', 0);
select t.err('A ne moze dodati tarifu', $q$insert into public.tariffs(zone_id,name,duration_minutes,price_cents) values (current_setting('t.zone')::uuid,'x',999,1)$q$, 'row-level security');

-- ============================================================ B: BLAGAJNIK
\echo
\echo '=== B (blagajnik)'
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.err('prodaja bez otvorene smjene odbijena',
  $q$select public.sell_permit_counter(current_setting('t.pm')::uuid,'SA-123-AB','cash','keyB-0000-1')$q$, 'no_open_shift');
select public.open_shift(1000) is not null as smjena_otvorena;
select t.err('druga otvorena smjena odbijena', $q$select public.open_shift(0)$q$, 'shift_already_open');
select set_config('t.permB', public.sell_permit_counter(current_setting('t.pm')::uuid,'sa 123 ab','cash','keyB-0000-1','Pero Peric')::text, false);
select t.eq('prodaja mjesecne karte gotovinom', (current_setting('t.permB') is not null)::text, 'true');
select t.eq('ponovljen zahtjev = ista karta (dupli klik)',
  public.sell_permit_counter(current_setting('t.pm')::uuid,'SA-123-AB','cash','keyB-0000-1')::text, current_setting('t.permB'));
select t.err('ista tablica upisana s crticama = preklapanje, odbijeno',
  $q$select public.sell_permit_counter(current_setting('t.pd')::uuid,'SA-123-AB','cash','keyB-0000-2')$q$, 'permit_overlap');
select t.err('losa tablica odbijena',
  $q$select public.sell_permit_counter(current_setting('t.pd')::uuid,'a','cash','keyB-0000-3')$q$, 'bad_plate');
select t.err('lose placanje odbijeno',
  $q$select public.sell_permit_counter(current_setting('t.pd')::uuid,'TZ-555-AA','bitcoin','keyB-0000-4')$q$, 'bad_method');
select public.sell_permit_counter(current_setting('t.pd')::uuid,'TZ-555-AA','cash','keyB-0000-5') is not null as dnevna_gotovina;
select set_config('t.permK', public.sell_permit_counter(current_setting('t.pd')::uuid,'K-111-AA','card','keyB-0000-6')::text, false);
select t.eq('B vidi svoje 3 uplate', (select count(*)::text from public.payments), '3');
select t.eq('B ne vidi sesije', (select count(*)::text from public.sessions), '0');
select t.eq('B vidi samo karte koje je prodao', (select count(*)::text from public.permits), '3');
select t.err('B ne moze staff_payments', $q$select * from public.staff_payments(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('B ne moze direktno pisati u permits', $q$insert into public.permits(permit_type_id,plate,city,valid_from,valid_to,sold_channel,price_cents) values (current_setting('t.pm')::uuid,'HACK123','Tuzla',now(),now()+interval '1 day','cashier',0)$q$, 'permission denied');
select t.err('B ne moze mijenjati cijene', $q$insert into public.tariffs(zone_id,name,duration_minutes,price_cents) values (current_setting('t.zone')::uuid,'x',999,1)$q$, 'row-level security');
select t.eq('B zatvara smjenu: ocekivano 1000+4000+800 = 5800 (kartica se ne racuna)',
  (select expected_cents::text || '/' || difference_cents::text from public.close_shift(5800, 'tacno')), '5800/0');
select t.err('zatvaranje bez otvorene smjene odbijeno', $q$select * from public.close_shift(0)$q$, 'no_open_shift');
select t.err('prodaja poslije zatvaranja odbijena',
  $q$select public.sell_permit_counter(current_setting('t.pd')::uuid,'NN-000-NN','cash','keyB-0000-7')$q$, 'no_open_shift');

-- ============================================================ C: KONTROLOR
\echo
\echo '=== C (kontrolor)'
reset role; set role authenticated; set test.uid='33333333-3333-3333-3333-333333333333';
select t.eq('vazi zbog sesije (tablica s razmacima i malim slovima)',
  (select valid::text || '/' || source from public.check_plate('a12 b 345', current_setting('t.zone')::uuid)), 'true/session');
select t.eq('vazi zbog karte s blagajne',
  (select valid::text || '/' || source from public.check_plate('SA-123-AB', current_setting('t.zone')::uuid)), 'true/permit');
select t.eq('nepoznata tablica ne vazi',
  (select valid::text || '/' || source from public.check_plate('XX-000-XX', current_setting('t.zone')::uuid)), 'false/none');
select t.err('losa tablica odbijena', $q$select * from public.check_plate('!', current_setting('t.zone')::uuid)$q$, 'bad_plate');
select t.err('nepoznata zona odbijena', $q$select * from public.check_plate('SA-123-AB', '00000000-0000-0000-0000-000000000000')$q$, 'zone_not_found');
select t.eq('C ne vidi uplate', (select count(*)::text from public.payments), '0');
select t.eq('C ne vidi karte', (select count(*)::text from public.permits), '0');
select t.eq('C ne vidi sesije', (select count(*)::text from public.sessions), '0');
select t.eq('C ne vidi vozila', (select count(*)::text from public.vehicles), '0');
select t.eq('C ne vidi racune', (select count(*)::text from public.receipts), '0');
select t.eq('C ne vidi evidenciju', (select count(*)::text from public.audit_log), '0');
select t.eq('C vidi samo svoj profil', (select count(*)::text from public.profiles), '1');
select t.err('C ne moze otvoriti smjenu', $q$select public.open_shift(0)$q$, 'forbidden');
select t.err('C ne moze staff_payments', $q$select * from public.staff_payments(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');

-- ============================================================= D: FINANSIJE
\echo
\echo '=== D (finansije)'
reset role; set role authenticated; set test.uid='44444444-4444-4444-4444-444444444444';
select t.eq('D vidi svih 5 uplata', (select count(*)::text from public.staff_payments(now()-interval '1 day', now()+interval '1 day')), '5');
select t.eq('D ne vidi e-mail kupaca', (select count(buyer_email)::text from public.staff_payments(now()-interval '1 day', now()+interval '1 day')), '0');
select t.eq('filter po kanalu: blagajna = 3', (select count(*)::text from public.staff_payments(now()-interval '1 day', now()+interval '1 day', 'cashier')), '3');
select t.eq('sve uplate imaju racun i status fiskalizacije',
  (select count(*)::text from public.staff_payments(now()-interval '1 day', now()+interval '1 day') where fiscal_status = 'not_fiscalized' and receipt_number is not null), '5');
select t.eq('zbir: prihod 100+4000+4000+800+800 = 9700, gotovina 4800, kartica 4900',
  (select revenue_cents || '/' || cash_cents || '/' || card_cents || '/' || payments_count from public.staff_summary(now()-interval '1 day', now()+interval '1 day')), '9700/4800/4900/5');
select t.eq('aktivne sesije 1, aktivne karte 4',
  (select active_sessions || '/' || active_permits from public.staff_summary(now()-interval '1 day', now()+interval '1 day')), '1/4');
select t.eq('D vidi sve sesije (samo citanje)', (select count(*)::text from public.sessions), '1');
select t.eq('D ne vidi evidenciju radnji', (select count(*)::text from public.audit_log), '0');
select t.err('D ne moze mijenjati uloge', $q$select public.admin_set_role('11111111-1111-1111-1111-111111111111','admin')$q$, 'forbidden');
select t.err('D ne moze ponistiti kartu', $q$select public.admin_cancel_permit(current_setting('t.permK')::uuid, 'x')$q$, 'forbidden');
select t.err('D ne moze mijenjati placanja', $q$update public.payments set amount_cents=0$q$, 'permission denied');
select t.err('D ne moze otvoriti smjenu', $q$select public.open_shift(0)$q$, 'forbidden');

-- ================================================================== E: ADMIN
\echo
\echo '=== E (admin)'
reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.eq('admin vidi e-mail kupaca (2 uplate vozaca)', (select count(buyer_email)::text from public.staff_payments(now()-interval '1 day', now()+interval '1 day')), '2');
select t.eq('admin vidi evidenciju radnji (>= 6 zapisa)', (select (count(*) >= 6)::text from public.audit_log), 'true');
select t.eq('admin pronalazi korisnika po e-mailu', (select role from public.admin_find_user('A@X.ba')), 'user');
select t.err('admin ne moze sam sebi oduzeti admina', $q$select public.admin_set_role('55555555-5555-5555-5555-555555555555','user')$q$, 'cannot_demote_self');
select t.err('nepostojeca uloga odbijena', $q$select public.admin_set_role('11111111-1111-1111-1111-111111111111','vlasnik')$q$, 'bad_role');
select public.admin_set_role('11111111-1111-1111-1111-111111111111','cashier');
select t.eq('uloga promijenjena', (select role from public.admin_find_user('a@x.ba')), 'cashier');
select public.admin_set_role('11111111-1111-1111-1111-111111111111','user');
select t.rows('admin mijenja cijenu tarife (1 red)', 'update public.tariffs set price_cents = 150 where duration_minutes = 60', 1);
select t.rows('admin mijenja naziv zone', $q$update public.zones set name = 'Zona A (nova)'$q$, 1);
select t.err('admin ne moze mijenjati oblik zone iz aplikacije', $q$update public.zones set geom = 'SRID=4326;MULTIPOLYGON(((18.7000 44.5400,18.7010 44.5400,18.7010 44.5390,18.7000 44.5390,18.7000 44.5400)))'$q$, 'permission denied');
select t.eq('karta K prije ponistavanja vazi',
  (select valid::text from public.check_plate('K-111-AA', current_setting('t.zone')::uuid)), 'true');
select public.admin_cancel_permit(current_setting('t.permK')::uuid, 'pogresna prodaja');
select t.eq('poslije ponistavanja karta ne vazi',
  (select valid::text from public.check_plate('K-111-AA', current_setting('t.zone')::uuid)), 'false');
select t.eq('uplata oznacena kao vracena',
  (select status from public.staff_payments(now()-interval '1 day', now()+interval '1 day') where plate = 'K111AA'), 'refunded');
select t.err('ponistavanje vec ponistene karte odbijeno', $q$select public.admin_cancel_permit(current_setting('t.permK')::uuid, 'opet')$q$, 'permit_not_found');
select t.err('admin ne moze mijenjati evidenciju', $q$update public.audit_log set action = 'x'$q$, 'permission denied');
select t.err('admin ne moze mijenjati racune direktno', $q$update public.receipts set fiscal_status = 'fiscalized'$q$, 'permission denied');

-- ======================================================= BRISANJE PODATAKA
\echo
\echo '=== Brisanje podataka'
reset role;
insert into public.vehicles(user_id, plate) values ('66666666-6666-6666-6666-666666666666','FFF111');
insert into public.sessions(user_id, vehicle_id, zone_id, tariff_id, start_at, end_at, status, total_cents)
  select '66666666-6666-6666-6666-666666666666', v.id, current_setting('t.zone')::uuid, current_setting('t.tar60')::uuid,
         now() - interval '3 hours', now() - interval '2 hours', 'active', 100
    from public.vehicles v where v.plate = 'FFF111';
insert into public.payments(session_id, user_id, provider, idempotency_key, amount_cents, status, receipt_number)
  select s.id, s.user_id, 'fake', 'keyF-old-1', 100, 'succeeded', 'R-OLD-000001' from public.sessions s where s.user_id = '66666666-6666-6666-6666-666666666666';
select t.eq('racun nastaje automatski (trigger)', (select count(*)::text from public.receipts where receipt_number = 'R-OLD-000001'), '1');

set role authenticated; set test.uid='66666666-6666-6666-6666-666666666666';
insert into public.deletion_requests(user_id) values ('66666666-6666-6666-6666-666666666666');
select t.err('vozac ne moze obraditi zahtjev', $q$select public.admin_process_deletion((select id from public.deletion_requests limit 1))$q$, 'forbidden');
reset role; set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.deletion_requests(user_id) values ('11111111-1111-1111-1111-111111111111');
reset role; set role authenticated; set test.uid='44444444-4444-4444-4444-444444444444';
insert into public.deletion_requests(user_id) values ('44444444-4444-4444-4444-444444444444');

reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.eq('admin vidi 3 zahtjeva', (select count(*)::text from public.deletion_requests), '3');
select t.err('brisanje odbijeno dok vozac ima aktivnu sesiju/kartu',
  $q$select public.admin_process_deletion((select id from public.deletion_requests where user_id='11111111-1111-1111-1111-111111111111'))$q$, 'active_items_exist');
select t.err('brisanje naloga osoblja odbijeno',
  $q$select public.admin_process_deletion((select id from public.deletion_requests where user_id='44444444-4444-4444-4444-444444444444'))$q$, 'staff_account');
select public.admin_process_deletion((select id from public.deletion_requests where user_id='66666666-6666-6666-6666-666666666666'));
reset role;
select t.eq('nalog obrisan', (select count(*)::text from auth.users where id='66666666-6666-6666-6666-666666666666'), '0');
select t.eq('profil obrisan', (select count(*)::text from public.profiles where id='66666666-6666-6666-6666-666666666666'), '0');
select t.eq('tablica anonimizirana', (select count(*)::text from public.vehicles where plate like 'DEL%' and user_id is null), '1');
select t.eq('stara tablica vise ne postoji', (select count(*)::text from public.vehicles where plate = 'FFF111'), '0');
select t.eq('sesija ostaje bez veze s osobom', (select count(*)::text from public.sessions where user_id is null), '1');
select t.eq('uplata ostaje bez veze s osobom', (select count(*)::text from public.payments where receipt_number = 'R-OLD-000001' and user_id is null), '1');
select t.eq('racun ostaje (knjigovodstvo)', (select count(*)::text from public.receipts where receipt_number = 'R-OLD-000001'), '1');
select t.eq('zahtjev oznacen kao obradjen i bez veze s osobom',
  (select (completed_at is not null)::text || '/' || (user_id is null)::text from public.deletion_requests where completed_at is not null limit 1), 'true/true');

-- ======================================================== ostalo (kao vlasnik)
\echo
\echo '=== Ostalo'
select t.eq('karta traje tacno 1 mjesec po lokalnom vremenu',
  (select (valid_to = ((valid_from at time zone 'Europe/Sarajevo') + interval '1 month') at time zone 'Europe/Sarajevo')::text from public.permits where id = current_setting('t.permA')::uuid), 'true');
select t.eq('godisnja = 1 godina',
  (select (public.permit_end('2026-03-10 12:00+01', 'year', 1) = '2027-03-10 12:00+01'::timestamptz)::text), 'true');
select t.eq('mjesec preko kraja mjeseca (31.1. + 1 mj = 28.2.)',
  (select (public.permit_end('2027-01-31 12:00+01', 'month', 1) = '2027-02-28 12:00+01'::timestamptz)::text), 'true');
select t.err('evidencija se ne moze mijenjati ni kao vlasnik', $q$update public.audit_log set action = 'x'$q$, 'audit_log_is_append_only');
select t.err('evidencija se ne moze brisati ni kao vlasnik', $q$delete from public.audit_log$q$, 'audit_log_is_append_only');
select t.eq('anon ne vidi nista (karte)', (select count(*)::text from public.permit_types), '3');
set role anon; set test.uid='';
select t.err('anon ne moze citati karte', $q$select count(*) from public.permits$q$, 'permission denied');
select t.err('anon ne moze zvati check_plate', $q$select * from public.check_plate('SA-123-AB', current_setting('t.zone')::uuid)$q$, 'permission denied');
select t.err('anon ne moze zvati buy_permit', $q$select public.buy_permit(current_setting('t.pm')::uuid, current_setting('t.vehA')::uuid, 'keyanon-0001')$q$, 'permission denied');
reset role;
