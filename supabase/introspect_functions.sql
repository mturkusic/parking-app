-- SAMO ČITANJE: ispisuje tekst funkcija koje su mijenjane ili dodane van repozitorija.
-- Pokreni u Supabase SQL Editoru (New query -> Run). Rezultat je JEDNA ćelija teksta: klikni je, kopiraj sve i pošalji.
select string_agg(pg_get_functiondef(p.oid), E'\n\n-- ----------------------------------------\n\n' order by p.proname) as funkcije
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
   and p.proname in ('locate_parking_lot', 'admin_update_permit', 'admin_extend_permit', 'staff_permits',
                     'check_plate', 'plate_validity', 'list_zones', 'locate_zone', 'start_session', 'buy_permit', 'sell_permit_counter');
