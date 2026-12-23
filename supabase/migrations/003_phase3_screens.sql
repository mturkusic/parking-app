-- ============================================================================
-- 003: podrška za ekrane Faze 3 (osoblje, smjene, karte, evidencija promjena cijena)
-- Pokreće se jednom, poslije 002_staff_permits.sql.
-- ============================================================================

-- ------------------------------------------------ evidencija promjena cjenovnika --
-- Svaka izmjena tarifa, vrsta karata i zona (naziv, aktivnost) ostavlja trag: ko, šta, staro i novo.
create function public.audit_catalog_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb; n jsonb; eid text;
begin
  o := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'geom' - 'updated_at' end;
  n := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'geom' - 'updated_at' end;
  if tg_op = 'UPDATE' and o = n then return null; end if;   -- ništa se nije promijenilo
  eid := (case when tg_op = 'DELETE' then old.id else new.id end)::text;
  perform public.write_audit('catalog_' || lower(tg_op), tg_table_name, eid,
                             jsonb_build_object('old', o, 'new', n));
  return null;
end $$;

create trigger tariffs_audit      after insert or update or delete on public.tariffs
  for each row execute function public.audit_catalog_change();
create trigger permit_types_audit after insert or update or delete on public.permit_types
  for each row execute function public.audit_catalog_change();
create trigger zones_audit        after update on public.zones
  for each row execute function public.audit_catalog_change();

-- ------------------------------------------------------------- popis osoblja --
create function public.admin_list_staff()
returns table (id uuid, email text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin');
  return query
  select u.id, u.email::text, pr.role, u.created_at
    from auth.users u join public.profiles pr on pr.id = u.id
   where pr.role <> 'user'
   order by pr.role, u.email::text;
end $$;

-- -------------------------------------------------------------- pregled smjena --
create function public.staff_shifts(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid, cashier_email text, opened_at timestamptz, closed_at timestamptz,
  opening_cash_cents integer, expected_cash_cents integer, counted_cash_cents integer,
  difference_cents integer, note text
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.require_role('admin', 'finance');
  return query
  select s.id, u.email::text, s.opened_at, s.closed_at, s.opening_cash_cents,
         s.expected_cash_cents, s.counted_cash_cents,
         case when s.closed_at is not null then s.counted_cash_cents - s.expected_cash_cents end,
         s.note
    from public.cash_shifts s
    left join auth.users u on u.id = s.cashier_id
   where s.opened_at >= p_from and s.opened_at < p_to
   order by s.opened_at desc
   limit 200;
end $$;

-- ------------------------------------------------------------ pregled karata --
create function public.staff_permits(
  p_plate text default null, p_status text default null,
  p_limit integer default 50, p_offset integer default 0
) returns table (
  id uuid, plate text, type_name text, valid_from timestamptz, valid_to timestamptz,
  status text, sold_channel text, price_cents integer, currency text,
  holder_label text, buyer_email text, created_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  pl text := public.normalize_plate_text(p_plate);
begin
  perform public.require_role('admin', 'finance');
  if p_status is not null and p_status not in ('active', 'cancelled') then
    raise exception 'bad_status';
  end if;
  return query
  select pe.id, pe.plate, pt.name, pe.valid_from, pe.valid_to, pe.status, pe.sold_channel,
         pe.price_cents, pe.currency, pe.holder_label,
         case when public.app_role() = 'admin' then u.email::text end,
         pe.created_at
    from public.permits pe
    join public.permit_types pt on pt.id = pe.permit_type_id
    left join auth.users u on u.id = pe.user_id
   where (pl = '' or pe.plate like pl || '%')
     and (p_status is null or pe.status = p_status)
   order by pe.created_at desc
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;

-- ------------------------------------------------------------------ dozvole --
revoke all on function
  public.audit_catalog_change(), public.admin_list_staff(),
  public.staff_shifts(timestamptz, timestamptz),
  public.staff_permits(text, text, integer, integer)
from public, anon, authenticated;

grant execute on function
  public.admin_list_staff(),
  public.staff_shifts(timestamptz, timestamptz),
  public.staff_permits(text, text, integer, integer)
to authenticated;
