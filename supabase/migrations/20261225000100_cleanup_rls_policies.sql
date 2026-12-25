-- 1) Ukloni duple DELETE politike
drop policy if exists permit_types_admin_delete on public.permit_types;
drop policy if exists tariffs_admin_delete on public.tariffs;
drop policy if exists violation_types_admin_delete on public.violation_types;

-- 2) Prebaci zones_admin_insert sa roles={public} na roles={authenticated}
drop policy if exists zones_admin_insert on public.zones;

create policy zones_admin_insert
on public.zones
for insert
to authenticated
with check (
  public.has_role('admin')
);
