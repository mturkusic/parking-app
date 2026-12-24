-- PROBNE vrste karata i PROBNE cijene. Prave cijene i vrste unosi admin.
-- Pokreni jednom, poslije 002_staff_permits.sql. (Satne karte su tarife u zonama: 1 sat, 2 sata, 3 sata.)
insert into public.permit_types (name, kind, period_unit, period_count, city, zone_id, price_cents)
values
  ('Dnevna karta',   'daily',   'day',   1, 'Tuzla', null,   800),
  ('Mjesečna karta', 'monthly', 'month', 1, 'Tuzla', null,  4000),
  ('Godišnja karta', 'yearly',  'year',  1, 'Tuzla', null, 40000)
on conflict (city, name) do nothing;
