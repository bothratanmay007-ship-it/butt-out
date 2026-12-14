-- Allowance engine, day close, XP, streaks.
alter table public.years drop constraint years_baseline_check;
alter table public.years add constraint years_baseline_check check (baseline >= 0 and baseline <= 100);

create or replace function public.bo_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.bo_uid() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Numbers for one day, given all earlier days are closed.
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
    where l.user_id = p_uid and l.year_id = y.id and l.day < p_day and y.end_date - l.day > 0;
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
    select over into r from day_ledger where user_id = p_uid and day = d;
    exit when not found or r.over > 0;
    n := n + 1; d := d - 1;
  end loop;
  return n;
end $$;

create or replace function public.bo_xp(p_uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select starting_xp from years where user_id = p_uid and year_no = 1), 0)
       + coalesce((select sum(amount) from xp_events where user_id = p_uid), 0)::int
$$;

create or replace function public.bo_give_xp(p_uid uuid, p_amount int, p_reason text, p_ref text, p_day date default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_amount = 0 then return false; end if;
  insert into xp_events (user_id, day, amount, reason, ref)
    values (p_uid, coalesce(p_day, bo_today()), p_amount, p_reason, p_ref)
    on conflict (user_id, reason, ref) where ref is not null do nothing;
  return found;
end $$;

create or replace function public.bo_feed(p_uid uuid, p_kind text, p_text text, p_data jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into feed (user_id, kind, text, data) values (p_uid, p_kind, p_text, p_data)
$$;

-- Make sure a year exists that covers p_day (rolls years forward).
create or replace function public.bo_ensure_year(p_uid uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare y years%rowtype; v_spend numeric; v_base numeric;
begin
  loop
    if exists (select 1 from years where user_id = p_uid and p_day between start_date and end_date) then return; end if;
    select * into y from years where user_id = p_uid order by year_no desc limit 1;
    if not found or y.end_date >= p_day then return; end if;
    select coalesce(sum(amount), 0) into v_spend from expenses
      where user_id = p_uid and not deleted and spent_on between y.start_date and y.end_date;
    v_base := greatest(0, y.baseline - v_spend / 365 / y.price);
    insert into years (user_id, year_no, start_date, end_date, baseline, price)
      values (p_uid, y.year_no + 1, y.end_date + 1, y.end_date + 365, round(v_base, 4), y.price);
    perform bo_feed(p_uid, 'year', 'started year ' || (y.year_no + 1) || ' at ' || round(v_base, 2) || ' a day',
                    jsonb_build_object('baseline', v_base));
  end loop;
end $$;

-- Close every finished day for one person. Idempotent.
create or replace function public.bo_close_user(p_uid uuid) returns int
language plpgsql security definer set search_path = public as $$
declare d date; v_today date := bo_today(); c record; v_smoked numeric; v_over numeric; v_under numeric;
        v_xp int; n int := 0; v_streak int;
begin
  select max(day) + 1 into d from day_ledger where user_id = p_uid;
  if d is null then select min(start_date) into d from years where user_id = p_uid; end if;
  if d is null then return 0; end if;
  while d < v_today and n < 800 loop
    perform bo_ensure_year(p_uid, d);
    select * into c from bo_calc(p_uid, d);
    exit when c.year_id is null;
    select coalesce(sum(qty), 0) into v_smoked from smoke_logs where user_id = p_uid and day = d and not deleted;
    v_over := greatest(0, v_smoked - c.allowance);
    v_under := greatest(0, c.allowance - v_smoked);
    v_xp := (20 * v_under - 20 * v_over)::int + case when v_over = 0 then 20 else 0 end;
    insert into day_ledger (user_id, day, year_id, baseline, spend_cut, payback, bonus, carry_in, raw, allowance, carry,
                            smoked, over, under, xp)
      values (p_uid, d, c.year_id, c.baseline, c.spend_cut, c.payback, c.bonus, c.carry_in, c.raw, c.allowance, c.carry,
              v_smoked, v_over, v_under, v_xp);
    if v_under > 0 then perform bo_give_xp(p_uid, (20 * v_under)::int, 'under', 'day:' || d, d); end if;
    if v_over > 0 then perform bo_give_xp(p_uid, -(20 * v_over)::int, 'over', 'day:' || d, d); end if;
    if v_over = 0 then
      perform bo_give_xp(p_uid, 20, 'clean_day', 'day:' || d, d);
      v_streak := bo_streak(p_uid, d);
      if v_streak in (3, 7, 30, 100) then
        perform bo_give_xp(p_uid, case v_streak when 3 then 30 when 7 then 100 when 30 then 500 else 2000 end,
                           'streak', 'streak:' || d, d);
        perform bo_feed(p_uid, 'streak', 'hit a ' || v_streak || '-day streak', jsonb_build_object('streak', v_streak));
      end if;
    end if;
    d := d + 1; n := n + 1;
  end loop;
  return n;
end $$;
