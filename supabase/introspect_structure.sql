-- SAMO ČITANJE: ništa ne mijenja u bazi. Ispisuje stvarnu strukturu baze (tabele, kolone, pravila, prava, funkcije).
-- Pokreni u Supabase SQL Editoru (New query -> Run). Rezultat je JEDNA ćelija teksta: klikni je, kopiraj sve i pošalji.
select string_agg(line, E'\n' order by s, line) as izvjestaj from (
  select 1 as s, 'TABELA ' || c.relname || ' [RLS ' || case when c.relrowsecurity then 'DA' else 'NE' end || '] ' ||
         string_agg(a.attname || ' ' || format_type(a.atttypid, a.atttypmod) ||
                    case when a.attnotnull then ' NOT NULL' else '' end ||
                    coalesce(' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid), ''), ', ' order by a.attnum) as line
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
   where c.relkind = 'r'
   group by c.oid, c.relname, c.relrowsecurity
  union all
  select 2, 'OGRANICENJE ' || conrelid::regclass || ': ' || pg_get_constraintdef(oid)
    from pg_constraint where connamespace = 'public'::regnamespace and contype in ('c', 'u', 'f', 'x')
  union all
  select 3, 'POLITIKA ' || tablename || ' | ' || policyname || ' | ' || cmd || ' | uloge ' || array_to_string(roles, ',') ||
            ' | USING ' || coalesce(qual, '-') || ' | CHECK ' || coalesce(with_check, '-')
    from pg_policies where schemaname = 'public'
  union all
  select 4, 'PRAVA ' || table_name || ' | ' || grantee || ': ' || string_agg(privilege_type, ',' order by privilege_type)
    from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'authenticated')
   group by table_name, grantee
  union all
  select 5, 'PRAVA-KOLONE ' || table_name || '.' || column_name || ' | ' || grantee || ': ' || string_agg(privilege_type, ',' order by privilege_type)
    from information_schema.column_privileges
   where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE')
   group by table_name, column_name, grantee
  union all
  select 6, 'FUNKCIJA ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') | ' ||
            case when p.prosecdef then 'SECURITY DEFINER' else 'INVOKER' end || ' | izvrsavaju: ' ||
            coalesce((select string_agg(distinct r.rolname, ',') from pg_roles r
                       where r.rolname in ('anon', 'authenticated') and has_function_privilege(r.oid, p.oid, 'EXECUTE')), '-')
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  union all
  select 7, 'OKIDAC ' || c.relname || ' | ' || t.tgname || ' | ' || pg_get_triggerdef(t.oid)
    from pg_trigger t join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where not t.tgisinternal
) x;
