-- PROBNI PODACI. Ovo NIJE prava zona nijednog grada: samo mali pravougaonik
-- u centru Tuzle da bi karta imala šta prikazati. Prave zone i cijene unosiš sam.
-- Pokreni jednom, poslije 001_init.sql.

with z as (
  insert into public.zones (city, code, name, geom)
  values (
    'Tuzla', 'A', 'Probna zona A',
    ST_Multi(ST_GeomFromText(
      'POLYGON((18.6700 44.5395, 18.6760 44.5395, 18.6760 44.5365, 18.6700 44.5365, 18.6700 44.5395))', 4326
    ))::geography
  )
  on conflict (city, code) do update set name = excluded.name
  returning id
)
insert into public.tariffs (zone_id, name, duration_minutes, price_cents)
select z.id, v.name, v.minutes, v.price
from z, (values
  ('1 sat',      60,  100),
  ('2 sata',    120,  200),
  ('3 sata',    180,  300),
  ('Cijeli dan', 720, 800)
) as v(name, minutes, price)
on conflict (zone_id, duration_minutes) do nothing;
