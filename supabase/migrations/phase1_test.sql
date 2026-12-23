-- Kontrolna provjera nakon migracije 002.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'staff_members','permit_products','parking_permits','cash_registers',
    'cash_shifts','cash_transactions','audit_logs'
  )
order by table_name;

select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'staff_members','permit_products','parking_permits','cash_registers',
    'cash_shifts','cash_transactions','audit_logs'
  )
order by c.relname;

select policyname, tablename, cmd
from pg_policies
where schemaname = 'public'
  and tablename in (
    'staff_members','permit_products','parking_permits','cash_registers',
    'cash_shifts','cash_transactions','audit_logs'
  )
order by tablename, policyname;
