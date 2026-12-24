-- Testovi za 004_violations.sql. Pokreću se POSLIJE phase1_test.sql i phase3_test.sql
-- (koriste njihove korisnike i podatke): A vozač, B blagajnik, C kontrolor, D finansije, E admin.
\set ON_ERROR_STOP off
\set QUIET on
set client_min_messages = notice;
reset role;

\echo
\echo '=== 004: priprema (admin dodaje vrste prekrsaja, iznosi su samo za test)'
select set_config('t.zone', (select id::text from public.zones limit 1), false);
set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.rows('admin dodaje vrstu prekrsaja', $q$insert into public.violation_types(name, amount_cents) values ('Test prekrsaj A', 5000), ('Test prekrsaj B', 2000)$q$, 2);
select t.rows('admin gasi vrstu B', $q$update public.violation_types set active = false where name = 'Test prekrsaj B'$q$, 1);
select t.err('negativan iznos odbijen', $q$insert into public.violation_types(name, amount_cents) values ('Los', -1)$q$, 'check constraint');
reset role;
select set_config('t.vtA', (select id::text from public.violation_types where name = 'Test prekrsaj A'), false);
select set_config('t.vtB', (select id::text from public.violation_types where name = 'Test prekrsaj B'), false);
select t.eq('evidencija: izmjena vrsta prekrsaja je zabiljezena', (select (count(*) >= 3)::text from public.audit_log where entity = 'violation_types'), 'true');

\echo
\echo '=== 004: vozac i ostali bez prava'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
select t.err('vozac ne moze izdati nalog', $q$select public.issue_violation('NN000NN', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyA-viol-001')$q$, 'forbidden');
select t.err('vozac ne moze my_violations', $q$select * from public.my_violations()$q$, 'forbidden');
select t.err('vozac ne moze find_violations', $q$select * from public.find_violations('NN000NN')$q$, 'forbidden');
select t.err('vozac ne moze staff_violations', $q$select * from public.staff_violations(now()-interval '1 day', now()+interval '1 day')$q$, 'forbidden');
select t.err('vozac ne cita tabelu naloga', $q$select count(*) from public.violations$q$, 'permission denied');
select t.eq('vozac vidi samo aktivne vrste prekrsaja', (select count(*)::text from public.violation_types), '1');
select t.rows('vozac ne moze mijenjati vrste prekrsaja (RLS: 0 redova)', 'update public.violation_types set amount_cents = 0', 0);
select t.err('vozac ne moze dodati vrstu prekrsaja', $q$insert into public.violation_types(name, amount_cents) values ('Hack', 0)$q$, 'row-level security');

\echo
\echo '=== 004: kontrolor izdaje nalog'
reset role; set role authenticated; set test.uid='33333333-3333-3333-3333-333333333333';
select set_config('t.v1', public.issue_violation('nn-000-nn', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, 'bez karte', 'keyC-viol-001')::text, false);
select t.eq('nalog izdat', (current_setting('t.v1') is not null)::text, 'true');
select t.eq('isti kljuc = isti nalog (dupli klik)', public.issue_violation('NN000NN', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, 'bez karte', 'keyC-viol-001')::text, current_setting('t.v1'));
select t.err('isti prekrsaj u zadnjih 60 minuta odbijen', $q$select public.issue_violation('NN000NN', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyC-viol-002')$q$, 'violation_exists');
select t.err('tablica koja vazi (aktivna sesija vozaca) ne dobija nalog', $q$select public.issue_violation('A12-B-345', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyC-viol-003')$q$, 'plate_valid');
select t.err('tablica s kartom ne dobija nalog', $q$select public.issue_violation('SA-123-AB', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyC-viol-004')$q$, 'plate_valid');
select t.err('ugasena vrsta prekrsaja odbijena', $q$select public.issue_violation('ZZ111ZZ', current_setting('t.zone')::uuid, current_setting('t.vtB')::uuid, null, 'keyC-viol-005')$q$, 'violation_type_not_found');
select t.err('losa tablica odbijena', $q$select public.issue_violation('!', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyC-viol-006')$q$, 'bad_plate');
select t.err('nepoznata zona odbijena', $q$select public.issue_violation('ZZ111ZZ', '00000000-0000-0000-0000-000000000000', current_setting('t.vtA')::uuid, null, 'keyC-viol-007')$q$, 'zone_not_found');
select t.err('kratak kljuc odbijen', $q$select public.issue_violation('ZZ111ZZ', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'x')$q$, 'bad_idempotency_key');
select t.err('predug opis odbijen', format($q$select public.issue_violation('ZZ111ZZ', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, %L, 'keyC-viol-008')$q$, repeat('x', 301)), 'note_too_long');
select t.eq('kontrolor vidi svoj nalog (iznos prepisan iz vrste, tablica normalizovana)',
  (select plate || '/' || amount_cents || '/' || status from public.my_violations()), 'NN000NN/5000/issued');
select t.eq('broj naloga ima oblik N-GGGG-NNNNNN', (select (number ~ '^N-[0-9]{4}-[0-9]{6}$')::text from public.my_violations()), 'true');
select t.eq('podaci za stampu: kontrolor, zona, iznos',
  (select plate || '/' || amount_cents || '/' || inspector_email from public.violation_print(current_setting('t.v1')::uuid)), 'NN000NN/5000/c@x.ba');
select t.err('kontrolor ne moze naplatiti nalog', $q$select public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyC-pay-0001')$q$, 'forbidden');
select t.err('kontrolor ne moze traziti naloge drugih', $q$select * from public.find_violations('NN000NN')$q$, 'forbidden');
select t.err('kontrolor ne moze ponistiti nalog', $q$select public.cancel_violation(current_setting('t.v1')::uuid, 'x')$q$, 'forbidden');
select t.err('kontrolor ne cita tabelu naloga', $q$select count(*) from public.violations$q$, 'permission denied');
select t.err('kontrolor ne moze mijenjati nalog direktno', $q$update public.violations set amount_cents = 0$q$, 'permission denied');

\echo
\echo '=== 004: blagajnik naplacuje'
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select t.err('trazenje bez uslova odbijeno', $q$select * from public.find_violations()$q$, 'search_required');
select t.eq('trazenje po tablici (s crticama)', (select count(*)::text from public.find_violations('nn-000-nn')), '1');
select t.eq('trazenje po broju naloga', (select count(*)::text from public.find_violations(null, (select number from public.find_violations('NN000NN')))), '1');
select t.err('naplata bez otvorene smjene odbijena', $q$select public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyB-pay-0001')$q$, 'no_open_shift');
select public.open_shift(1000) is not null as smjena_otvorena;
select t.err('lose placanje odbijeno', $q$select public.pay_violation_counter(current_setting('t.v1')::uuid, 'bitcoin', 'keyB-pay-0002')$q$, 'bad_method');
select set_config('t.pay1', public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyB-pay-0003')::text, false);
select t.eq('nalog naplacen', (current_setting('t.pay1') is not null)::text, 'true');
select t.eq('ponovljen zahtjev = isto placanje (dupli klik)', public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyB-pay-0003')::text, current_setting('t.pay1'));
select t.err('drugi pokusaj sa novim kljucem odbijen (vec placen)', $q$select public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyB-pay-0004')$q$, 'violation_not_payable');
select t.err('isti kljuc za drugi nalog odbijen', $q$select public.pay_violation_counter('00000000-0000-0000-0000-000000000000', 'cash', 'keyB-pay-0003')$q$, 'idempotency_conflict');
select t.eq('nalog je u statusu placeno', (select status from public.find_violations('NN000NN')), 'paid');
select t.eq('blagajnik vidi placanje naloga (tip, nacin, iznos, racun)',
  (select kind || '/' || method || '/' || amount_cents || '/' || (receipt_number is not null)::text from public.payments where violation_id = current_setting('t.v1')::uuid), 'violation/cash/5000/true');
select t.eq('zatvaranje smjene racuna i naloge: 1000 + 5000 = 6000, razlika 0',
  (select expected_cents || '/' || difference_cents from public.close_shift(6000)), '6000/0');

\echo
\echo '=== 004: finansije'
reset role; set role authenticated; set test.uid='44444444-4444-4444-4444-444444444444';
select t.eq('finansije vide nalog s e-mailom kontrolora', (select count(*)::text || '/' || max(inspector_email) from public.staff_violations(now()-interval '1 day', now()+interval '1 day')), '1/c@x.ba');
select t.eq('filter placeni = 1', (select count(*)::text from public.staff_violations(now()-interval '1 day', now()+interval '1 day', 'paid')), '1');
select t.eq('filter izdati = 0', (select count(*)::text from public.staff_violations(now()-interval '1 day', now()+interval '1 day', 'issued')), '0');
select t.err('losa vrijednost statusa', $q$select * from public.staff_violations(now()-interval '1 day', now()+interval '1 day', 'x')$q$, 'bad_status');
select t.err('finansije ne mogu izdati nalog', $q$select public.issue_violation('ZZ111ZZ', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyD-viol-001')$q$, 'forbidden');
select t.err('finansije ne mogu naplatiti', $q$select public.pay_violation_counter(current_setting('t.v1')::uuid, 'cash', 'keyD-pay-0001')$q$, 'forbidden');
select t.err('finansije ne mogu ponistiti', $q$select public.cancel_violation(current_setting('t.v1')::uuid, 'x')$q$, 'forbidden');
select t.eq('uplata naloga se vidi u pregledu uplata (tip nalog, tablica)',
  (select kind || '/' || plate from public.staff_payments(now()-interval '1 day', now()+interval '1 day') where kind = 'nalog'), 'nalog/NN000NN');

\echo
\echo '=== 004: admin'
reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.err('placen nalog se ne moze ponistiti', $q$select public.cancel_violation(current_setting('t.v1')::uuid, 'greska')$q$, 'violation_paid');
select set_config('t.v2', public.issue_violation('QQ222QQ', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyE-viol-001')::text, false);
select t.eq('admin moze izdati nalog', (current_setting('t.v2') is not null)::text, 'true');
select t.err('ponistavanje bez razloga odbijeno', $q$select public.cancel_violation(current_setting('t.v2')::uuid, '  ')$q$, 'reason_required');
select public.cancel_violation(current_setting('t.v2')::uuid, 'greska kontrolora');
select t.eq('nalog je ponisten s razlogom', (select status || '/' || cancel_reason from public.staff_violations(now()-interval '1 day', now()+interval '1 day', 'cancelled')), 'cancelled/greska kontrolora');
select t.err('ponisten nalog se ne moze ponistiti ponovo', $q$select public.cancel_violation(current_setting('t.v2')::uuid, 'opet')$q$, 'violation_not_cancellable');
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select public.open_shift(0) is not null as druga_smjena;
select t.err('ponisten nalog se ne moze naplatiti', $q$select public.pay_violation_counter(current_setting('t.v2')::uuid, 'cash', 'keyB-pay-0005')$q$, 'violation_not_payable');
select public.close_shift(0);
reset role; set role authenticated; set test.uid='55555555-5555-5555-5555-555555555555';
select t.eq('ponisteni nalog se moze ponovo izdati odmah (ne blokira 60 min)', (public.issue_violation('QQ222QQ', current_setting('t.zone')::uuid, current_setting('t.vtA')::uuid, null, 'keyE-viol-002') is not null)::text, 'true');

\echo
\echo '=== 004: evidencija i integritet'
reset role;
select t.eq('evidencija: izdavanje (kontrolor i admin)', (select count(*)::text from public.audit_log where action = 'issue_violation'), '3');
select t.eq('evidencija: naplata', (select count(*)::text from public.audit_log where action = 'pay_violation'), '1');
select t.eq('evidencija: ponistavanje s razlogom', (select details->>'reason' from public.audit_log where action = 'cancel_violation'), 'greska kontrolora');
select t.err('jedan nalog ne moze imati dva uspjesna placanja', format($q$insert into public.payments(violation_id, provider, provider_ref, idempotency_key, kind, amount_cents, status, receipt_number, channel, method) values (%L, 'counter', 'x', 'dupkey-0001', 'violation', 5000, 'succeeded', 'R-X-1', 'cashier', 'cash')$q$, current_setting('t.v1')), 'duplicate key');
select t.err('placanje mora imati tacno jedan cilj', $q$insert into public.payments(provider, provider_ref, idempotency_key, kind, amount_cents, status, receipt_number, channel, method) values ('counter', 'y', 'dupkey-0002', 'violation', 1, 'succeeded', 'R-X-2', 'cashier', 'cash')$q$, 'payments_one_target');
