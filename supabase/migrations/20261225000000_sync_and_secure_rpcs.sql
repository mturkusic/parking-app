-- 1) admin_list_staff: samo admin
create or replace function public.admin_list_staff()
returns table(
  id uuid,
  email text,
  role text,
  full_name text,
  username text,
  created_at timestamp with time zone
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin');
  return query
  select
    u.id,
    u.email::text,
    p.role,
    p.full_name,
    p.username,
    u.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role in ('inspector', 'cashier', 'finance', 'admin')
  order by u.created_at desc;
end;
$function$;

-- 2) staff_report_payments: samo admin i finance
create or replace function public.staff_report_payments(
  p_from timestamp with time zone,
  p_to timestamp with time zone
)
returns table(
  id uuid,
  created_at timestamp with time zone,
  amount_cents integer,
  currency text,
  method text,
  channel text,
  status text,
  receipt_number text,
  plate text,
  kind text,
  cashier_name text,
  cashier_email text,
  permit_type_name text,
  permit_valid_from timestamp with time zone,
  permit_valid_to timestamp with time zone,
  violation_number text
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin', 'finance');
  return query
  select
    pay.id,
    pay.created_at,
    pay.amount_cents,
    pay.currency,
    pay.method,
    pay.channel,
    pay.status,
    pay.receipt_number,
    coalesce(pm.plate, v.plate) as plate,
    pay.kind,
    pr.full_name as cashier_name,
    u.email::text as cashier_email,
    pt.name as permit_type_name,
    pm.valid_from as permit_valid_from,
    pm.valid_to as permit_valid_to,
    v.number as violation_number
  from public.payments pay
  left join public.cash_shifts cs on cs.id = pay.shift_id
  left join public.profiles pr on pr.id = cs.cashier_id
  left join auth.users u on u.id = cs.cashier_id
  left join public.permits pm on pm.id = pay.permit_id
  left join public.permit_types pt on pt.id = pm.permit_type_id
  left join public.violations v on v.id = pay.violation_id
  where pay.created_at >= p_from
    and pay.created_at <= p_to
    and pay.status in ('succeeded', 'paid')
  order by pay.created_at desc
  limit 1000;
end;
$function$;

-- 3) staff_shifts: samo admin i finance
create or replace function public.staff_shifts(
  p_from timestamp with time zone,
  p_to timestamp with time zone
)
returns table(
  id uuid,
  cashier_name text,
  cashier_email text,
  opened_at timestamp with time zone,
  closed_at timestamp with time zone,
  opening_cash_cents integer,
  expected_cash_cents integer,
  counted_cash_cents integer,
  difference_cents integer,
  note text
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth'
as $function$
begin
  perform public.require_role('admin', 'finance');
  return query
  select
    cs.id,
    pr.full_name as cashier_name,
    u.email::text as cashier_email,
    cs.opened_at,
    cs.closed_at,
    cs.opening_cash_cents,
    cs.expected_cash_cents,
    cs.counted_cash_cents,
    case
      when cs.counted_cash_cents is not null and cs.expected_cash_cents is not null
        then (cs.counted_cash_cents - cs.expected_cash_cents)
      else null
    end as difference_cents,
    cs.note
  from public.cash_shifts cs
  left join public.profiles pr on pr.id = cs.cashier_id
  left join auth.users u on u.id = cs.cashier_id
  where cs.opened_at >= p_from
    and cs.opened_at <= p_to
  order by cs.opened_at desc;
end;
$function$;
