-- =====================================================================
-- 006_security_lockdown.sql  |  Zatvaranje pristupa koji nije potreban
-- Pokreni JEDNOM (sigurno je pokrenuti i više puta), u SQL Editoru: New query -> Run.
--
-- Zašto: ispis stvarne baze (25.12.2026) je pokazao da:
--  * odjavljeni korisnik (anon) ima prava na tabele parking_lots i permit_type_zones,
--    a na 11 funkcija ima pravo EXECUTE (nove funkcije dobiju to pravo same od sebe);
--  * niko od klijenata ne treba TRUNCATE, REFERENCES i TRIGGER;
--  * panel upisuje u zones kolone (color, center_lat, center_lng, radius_m) i dodaje nove zone,
--    a baza za to nije dala pravo, pa takve izmjene padaju;
--  * tabela permit_type_zones ima uključen RLS i nijednu politiku, pa se u nju ne može upisati.
--
-- NE DIRA funkciju email_for_username: ona mora ostati dostupna prije prijave, dok se
-- ne odluči kako će izgledati prijava korisničkim imenom (vidi docs/STATUS.md).
-- Pravila pristupa ostaju u RLS politikama: admin piše, ostali samo čitaju.
-- =====================================================================

-- 1) Odjavljeni korisnik (anon) nema pristup ničemu u šemi public.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

-- 2) Niko od klijenata ne smije brisati cijele tabele ni praviti veze/okidače.
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from authenticated;

-- 3) Funkcije koje rade s pravima vlasnika (SECURITY DEFINER): izvršava ih samo prijavljen korisnik.
--    Ko je smio prije, smije i dalje (authenticated); trigger funkcije ne izvršava niko.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_ok,
           (p.prorettype = 'trigger'::regtype) as is_trigger
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.prokind = 'f' and p.prosecdef
       and p.proname <> 'email_for_username'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    if r.is_trigger then
      execute format('revoke execute on function %s from authenticated', r.sig);
    elsif r.auth_ok then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- 4) permit_type_zones (zone na koje važi dugoročna karta): čitaju svi prijavljeni, piše samo admin.
do $$
begin
  if to_regclass('public.permit_type_zones') is not null then
    alter table public.permit_type_zones enable row level security;
    drop policy if exists permit_type_zones_read  on public.permit_type_zones;
    drop policy if exists permit_type_zones_admin on public.permit_type_zones;
    create policy permit_type_zones_read  on public.permit_type_zones for select to authenticated using (true);
    create policy permit_type_zones_admin on public.permit_type_zones for all to authenticated
      using (public.has_role('admin')) with check (public.has_role('admin'));
    grant select, insert, update, delete on public.permit_type_zones to authenticated;
  end if;
end $$;

-- 5) zones: panel smije slati i boju, središte i radijus. Pisati i dalje može samo admin (RLS politike).
do $$
declare ins_cols text; upd_cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into ins_cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'zones'
     and column_name in ('city', 'code', 'name', 'active', 'color', 'center_lat', 'center_lng', 'radius_m');
  select string_agg(quote_ident(column_name), ', ') into upd_cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'zones'
     and column_name in ('color', 'center_lat', 'center_lng', 'radius_m');
  if ins_cols is not null then execute format('grant insert (%s) on public.zones to authenticated', ins_cols); end if;
  if upd_cols is not null then execute format('grant update (%s) on public.zones to authenticated', upd_cols); end if;
end $$;
