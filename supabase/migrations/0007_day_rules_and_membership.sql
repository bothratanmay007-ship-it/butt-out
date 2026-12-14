-- 1) The day ends at 4am IST, not midnight.
-- 2) A day with nothing logged must be confirmed as a zero day before it earns XP (yesterday can be corrected instead).
-- 3) Log a cigarette for earlier today.
-- 4) One-off plans earn XP only when ticked Done (like routines).
-- 5) Leave the squad / admin removes a member.

create or replace function public.bo_today() returns date
language sql stable as $$ select ((now() at time zone 'Asia/Kolkata') - interval '4 hours')::date $$;

alter table public.day_ledger add column if not exists confirmed boolean not null default true;

create or replace function public.bo_day_xp(p_uid uuid, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare l day_ledger%rowtype; v_streak int; v_xp int;
begin
  select * into l from day_ledger where user_id = p_uid and day = p_day;
  v_xp := (20 * l.under - 20 * l.over)::int + case when l.over = 0 then 20 else 0 end;
  if l.under > 0 then perform bo_give_xp(p_uid, (20 * l.under)::int, 'under', 'day:' || p_day, p_day); end if;
  if l.over > 0 then perform bo_give_xp(p_uid, -(20 * l.over)::int, 'over', 'day:' || p_day, p_day); end if;
  if l.over = 0 then
    perform bo_give_xp(p_uid, 20, 'clean_day', 'day:' || p_day, p_day);
    v_streak := bo_streak(p_uid, p_day);
    if v_streak in (3, 7, 30, 100) then
      perform bo_give_xp(p_uid, case v_streak when 3 then 30 when 7 then 100 when 30 then 500 else 2000 end, 'streak', 'streak:' || p_day, p_day);
      perform bo_feed(p_uid, 'streak', 'hit a ' || v_streak || '-day streak', jsonb_build_object('streak', v_streak));
    end if;
  end if;
  update day_ledger set xp = v_xp where user_id = p_uid and day = p_day;
  return v_xp;
end $$;

create or replace function public.bo_close_user(p_uid uuid) returns int
language plpgsql security definer set search_path = public as $$
declare d date; v_today date := bo_today(); c record; v_smoked numeric; v_logs int; n int := 0;
begin
  select max(day) + 1 into d from day_ledger where user_id = p_uid;
  if d is null then select min(start_date) into d from years where user_id = p_uid; end if;
  if d is null then return 0; end if;
  while d < v_today and n < 800 loop
    perform bo_ensure_year(p_uid, d);
    select * into c from bo_calc(p_uid, d);
    exit when c.year_id is null;
    select coalesce(sum(qty), 0), count(*) into v_smoked, v_logs from smoke_logs where user_id = p_uid and day = d and not deleted;
    insert into day_ledger (user_id, day, year_id, baseline, spend_cut, payback, bonus, carry_in, raw, allowance, carry,
                            smoked, over, under, xp, confirmed)
      values (p_uid, d, c.year_id, c.baseline, c.spend_cut, c.payback, c.bonus, c.carry_in, c.raw, c.allowance, c.carry,
              v_smoked, greatest(0, v_smoked - c.allowance), greatest(0, c.allowance - v_smoked), 0, v_logs > 0);
    if v_logs > 0 then perform bo_day_xp(p_uid, d); end if;
    d := d + 1; n := n + 1;
  end loop;
  return n;
end $$;

-- Confirm an unlogged day: 0 = a real zero day; more = what was actually smoked (yesterday only).
create or replace function public.bo_confirm_day(p_day date, p_smoked numeric) returns int
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); l day_ledger%rowtype; i int; v_at timestamptz;
begin
  select * into l from day_ledger where user_id = v_uid and day = p_day and not confirmed;
  if not found then raise exception 'nothing to confirm for that day'; end if;
  if p_day < bo_today() - 7 then raise exception 'too late to confirm that day'; end if;
  if coalesce(p_smoked, 0) > 0 then
    if p_day <> bo_today() - 1 then raise exception 'only yesterday can be corrected; confirm older days as zero or leave them'; end if;
    if p_smoked > 100 or p_smoked * 2 <> floor(p_smoked * 2) then raise exception 'use whole or half numbers'; end if;
    v_at := (p_day + time '20:00') at time zone 'Asia/Kolkata';
    for i in 1 .. floor(p_smoked)::int loop
      insert into smoke_logs (user_id, at, day, qty, source) values (v_uid, v_at, p_day, 1, 'app');
    end loop;
    if p_smoked > floor(p_smoked) then insert into smoke_logs (user_id, at, day, qty, source) values (v_uid, v_at, p_day, 0.5, 'app'); end if;
    update day_ledger set smoked = p_smoked, over = greatest(0, p_smoked - allowance), under = greatest(0, allowance - p_smoked)
     where user_id = v_uid and day = p_day;
  end if;
  update day_ledger set confirmed = true where user_id = v_uid and day = p_day;
  return bo_day_xp(v_uid, p_day);
end $$;

create or replace function public.bo_log_at(p_qty numeric, p_at timestamptz) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint;
begin
  if p_qty not in (0.5, 1) then raise exception 'log 1 or 0.5'; end if;
  if p_at > now() + interval '1 minute' then raise exception 'that time hasn''t happened yet'; end if;
  if ((p_at at time zone 'Asia/Kolkata') - interval '4 hours')::date <> bo_today() then
    raise exception 'pick a time from today (the day runs 4am to 4am)';
  end if;
  insert into smoke_logs (user_id, at, day, qty, source) values (v_uid, p_at, bo_today(), p_qty, 'app') returning id into v_id;
  perform bo_feed(v_uid, 'log', case when p_qty = 1 then 'logged 1' else 'logged ½' end || ' (from ' ||
                  to_char(p_at at time zone 'Asia/Kolkata', 'HH12:MIam') || ')', jsonb_build_object('log_id', v_id, 'qty', p_qty));
  return v_id;
end $$;

-- One-off plans: Done tick earns +40 (uncapped); routines +15, max 2 a day.
create or replace function public.bo_session_done(p_aid bigint, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); a activities%rowtype; v_today date := bo_today(); v_xp int := 0; v_n int; v_streak int;
begin
  select * into a from activities where id = p_aid and not cancelled;
  if not found then raise exception 'plan not found'; end if;
  if not exists (select 1 from activity_people where activity_id = p_aid and user_id = v_uid and status = 'going') then
    raise exception 'join the plan first';
  end if;
  if p_day > v_today or p_day < v_today - 1 then raise exception 'you can tick off today''s or yesterday''s session'; end if;
  if not bo_is_session(p_aid, p_day) then raise exception 'no session that day'; end if;
  insert into session_done (activity_id, user_id, occ_date) values (p_aid, v_uid, p_day) on conflict do nothing;
  if not found then return 0; end if;
  delete from session_skips where activity_id = p_aid and user_id = v_uid and occ_date = p_day;
  if a.repeat_freq = 'none' then
    if bo_give_xp(v_uid, 40, 'activity', 'act:' || p_aid) then v_xp := 40; end if;
    perform bo_feed(v_uid, 'session', 'did ' || a.emoji || ' ' || a.title, jsonb_build_object('activity_id', p_aid));
    return v_xp;
  end if;
  select count(*) into v_n from xp_events where user_id = v_uid and reason = 'session' and day = v_today;
  if v_n < 2 and bo_give_xp(v_uid, 15, 'session', 'sess:' || p_aid || ':' || p_day) then v_xp := 15; end if;
  v_streak := bo_habit_streak(p_aid, v_uid);
  if v_streak >= 7 and bo_give_xp(v_uid, 50, 'habit_streak', 'hstreak7:' || p_aid) then v_xp := v_xp + 50; end if;
  if v_streak >= 30 and bo_give_xp(v_uid, 200, 'habit_streak', 'hstreak30:' || p_aid) then v_xp := v_xp + 200; end if;
  perform bo_feed(v_uid, 'session', 'did ' || a.emoji || ' ' || a.title || case when v_streak > 1 then ' (' || v_streak || ' in a row)' else '' end,
                  jsonb_build_object('activity_id', p_aid, 'streak', v_streak));
  return v_xp;
end $$;

create or replace function public.bo_undo_session(p_aid bigint, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  if p_day < bo_today() - 1 then raise exception 'too late to change'; end if;
  delete from session_done where activity_id = p_aid and user_id = v_uid and occ_date = p_day;
  delete from xp_events where user_id = v_uid and ((reason = 'session' and ref = 'sess:' || p_aid || ':' || p_day)
                                                   or (reason = 'activity' and ref = 'act:' || p_aid));
end $$;

-- Membership: leave, or admin removes someone. Their data goes with them.
create or replace function public.bo_remove_profile(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_admin boolean;
begin
  select name, is_admin into v_name, v_admin from profiles where id = p_uid;
  if not found then return; end if;
  update duels set winner = null where winner = p_uid;
  update activities set paid_by = host_id where paid_by = p_uid and host_id <> p_uid;
  delete from profiles where id = p_uid;
  if v_admin then
    update profiles set is_admin = true where id = (select id from profiles order by joined_at limit 1);
  end if;
  perform bo_feed(null, 'leave', v_name || ' left the squad', '{}');
end $$;

create or replace function public.bo_leave_squad() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bo_remove_profile(bo_uid());
end $$;

create or replace function public.bo_remove_member(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  if not (select is_admin from profiles where id = v_uid) then raise exception 'only the admin can remove people'; end if;
  if p_uid = v_uid then raise exception 'use Leave squad to remove yourself'; end if;
  perform bo_remove_profile(p_uid);
end $$;

-- Nightly close just after 4am IST (22:31 UTC).
select cron.unschedule('bo-nightly-tick');
select cron.schedule('bo-nightly-tick', '31 22 * * *', $$select public.bo_tick()$$);
