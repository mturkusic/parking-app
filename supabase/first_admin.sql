-- Postavlja PRVOG admina. Pokreni jednom u SQL Editoru, poslije što se u aplikaciji
-- registruješ tim e-mailom. Zamijeni adresu ispod svojom (zadrži navodnike).
-- Ostale uloge poslije dodjeljuje admin iz panela (funkcija admin_set_role).
update public.profiles
   set role = 'admin'
 where id = (select id from auth.users where lower(email) = lower('OVDJE-UPISI-SVOJ-EMAIL@primjer.ba'));

-- Provjera: treba da vrati 1 red s ulogom admin
select u.email, p.role
  from public.profiles p join auth.users u on u.id = p.id
 where p.role = 'admin';
