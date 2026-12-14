-- Unconfirmed (nothing-logged) days don't feed the yearly bonus, the streak or "not burned" until confirmed.
create or replace function public.bo_calc(p_uid uuid, p_day date)
returns table (year_id bigint, baseline numeric, price numeric, spend_cut numeric, payback numeric,
               bonus numeric, carry_in numeric, raw numeric, allowance numeric, carry numeric)
language plpgsql stable security definer set search_path = public as $$
declare y years%rowtype; v_spend numeric;
begin
  select * into y from years where user_id = p_uid and p_day between start_date and end_date;
  if not found then return; end if;
  year_id := y.id; baseline := y.baseline; price := y.price;
  select coalesce(sum(e.amount), 0) into v_spend from expenses e
    where e.user_id = p_uid and not e.deleted and e.spent_on between y.start_date and p_day;
  spend_cut := v_spend / 365 / y.price;
  select coalesce(sum(l.over), 0) / 7 into payback from day_ledger l
    where l.user_id = p_uid and l.day between p_day - 7 and p_day - 1;
  select coalesce(sum(l.under / (y.end_date - l.day)), 0) into bonus from day_ledger l
    where l.user_id = p_uid and l.year_id = y.id and l.day < p_day and y.end_date - l.day > 0 and l.confirmed;
  select coalesce((select l.carry from day_ledger l where l.user_id = p_uid and l.day = p_day - 1 and l.year_id = y.id), 0)
    into carry_in;
  raw := y.baseline - spend_cut - payback + bonus + carry_in;
  allowance := greatest(0, floor(raw * 2) / 2);
  carry := raw - allowance;
  return next;
end $$;

create or replace function public.bo_streak(p_uid uuid, p_upto date) returns int
language plpgsql stable security definer set search_path = public as $$
declare n int := 0; d date := p_upto; r record;
begin
  loop
    select over, confirmed into r from day_ledger where user_id = p_uid and day = d;
    exit when not found or r.over > 0 or not r.confirmed;
    n := n + 1; d := d - 1;
  end loop;
  return n;
end $$;

create or replace function public.bo_not_burned(p_uid uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum((y.baseline - l.smoked) * y.price), 0)
  from day_ledger l join years y on y.user_id = l.user_id and y.year_no = 1
  where l.user_id = p_uid and l.confirmed
$$;

revoke execute on function public.bo_calc(uuid, date), public.bo_streak(uuid, date), public.bo_not_burned(uuid) from public, anon, authenticated;
