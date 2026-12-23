-- Prije pokretanja: zamijeni adresu e-pošte adresom prvog administratorskog naloga.
-- Taj korisnik se prvo mora registrovati/prijaviti kroz postojeću mobilnu aplikaciju.
-- Pokrenuti nakon 002_phase1_foundation.sql.

insert into public.staff_members (user_id, full_name, role, active)
select id, 'Glavni administrator', 'superadmin', true
from auth.users
where lower(email) = lower('mturkusic@gmail.com')
on conflict (user_id) do update
set role = 'superadmin', active = true, updated_at = now();

-- Ako rezultat kaže INSERT 0 0, e-mail nije pronađen u auth.users.
