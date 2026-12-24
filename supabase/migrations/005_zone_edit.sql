-- ============================================================================
-- Faza 6a: admin može mijenjati oznaku (A, B...) i grad zone, ne samo naziv.
-- Pokreni JEDNOM, poslije 004_violations.sql (SQL Editor -> New query -> Run).
--
-- Oblik zone (geom) se i dalje NE mijenja iz aplikacije. Pravilo "samo admin" ostaje
-- u RLS politici zones_admin_update iz 002; ovdje se samo proširuje popis kolona.
-- Svaka izmjena ide u evidenciju radnji kroz postojeći okidač zones_audit (003).
-- ============================================================================

grant update (city, code, name, active) on public.zones to authenticated;

-- Čišćenje unosa i jasna greška umjesto tehničke poruke o jedinstvenosti.
create function public.zones_normalize() returns trigger
language plpgsql set search_path = public as $$
begin
  new.city := btrim(new.city);
  new.code := upper(btrim(new.code));
  new.name := btrim(new.name);
  if new.city = '' or new.code = '' or new.name = '' then
    raise exception 'zone_fields_required';
  end if;
  if length(new.code) > 5 then raise exception 'zone_code_too_long'; end if;
  if exists (select 1 from public.zones z
              where z.id <> new.id and lower(z.city) = lower(new.city) and z.code = new.code) then
    raise exception 'zone_code_taken';
  end if;
  return new;
end $$;

revoke execute on function public.zones_normalize() from public, anon, authenticated;

create trigger zones_normalize before update on public.zones
  for each row execute function public.zones_normalize();
