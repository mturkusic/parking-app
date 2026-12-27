-- SAMO ČITANJE: ništa ne mijenja u bazi. Ispisuje okidače, zadana prava i tijela funkcija koje još nisam vidio.
-- Pokreni u Supabase SQL Editoru (New query -> Run). Rezultat je JEDNA ćelija teksta: klikni je, kopiraj sve i pošalji.
select string_agg(line, E'\n' order by s, line) as izvjestaj from (
  select 1 as s, 'OKIDAC ' || c.relname || ' | ' || pg_get_triggerdef(t.oid) as line
    from pg_trigger t join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace and n.nspname in ('public', 'auth')
   where not t.tgisinternal
  union all
  select 2, 'ZADANA-PRAVA ' || coalesce(pg_get_userbyid(defaclrole), '?') || ' | ' || coalesce(defaclnamespace::regnamespace::text, 'sve seme') ||
            ' | ' || defaclobjtype::text || ' | ' || coalesce(defaclacl::text, '-')
    from pg_default_acl
  union all
  select 3, 'POGLED ' || c.relname || ' | ' || coalesce(array_to_string(c.reloptions, ','), '-')
    from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relkind in ('v', 'm')
  union all
  select 4, E'-- ' || p.proname || E'\n' || pg_get_functiondef(p.oid) || E'\n'
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and p.proname in ('email_for_username', 'admin_update_profile', 'my_sessions', 'handle_new_user', 'extend_session',
                       'staff_payments', 'staff_summary', 'close_shift', 'open_shift')
) x;
