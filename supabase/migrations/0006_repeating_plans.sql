-- Repeating plans (Google Calendar style), per-session Done check-ins, skips, per-session cost shares.

alter table public.activities
  add column repeat_freq text not null default 'none' check (repeat_freq in ('none','daily','weekly','monthly')),
  add column repeat_interval int not null default 1 check (repeat_interval between 1 and 52),
  add column repeat_days int[] not null default '{}',
  add column repeat_until date,
  add column repeat_count int check (repeat_count is null or repeat_count between 1 and 1000);

create table public.session_done (
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  occ_date date not null,
  at timestamptz not null default now(),
  primary key (activity_id, user_id, occ_date)
);
create table public.session_skips (
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  occ_date date not null,
  primary key (activity_id, user_id, occ_date)
);
create table public.session_shares (
  activity_id bigint not null references public.activities(id) on delete cascade,
  occ_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  paid_by uuid not null references public.profiles(id) on delete cascade,
  share numeric not null,
  primary key (activity_id, occ_date, user_id)
);
create table public.session_processed (
  activity_id bigint not null references public.activities(id) on delete cascade,
  occ_date date not null,
  primary key (activity_id, occ_date)
);
do $$
declare t text;
begin
  foreach t in array array['session_done','session_skips','session_shares','session_processed'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy members_read on public.%I for select to authenticated using (public.bo_is_member())', t);
  end loop;
end $$;

-- All session dates (IST) of a plan between two dates, honouring interval, weekdays, end date and count.
create or replace function public.bo_occ_dates(p_aid bigint, p_from date, p_to date) returns setof date
language plpgsql stable security definer set search_path = public as $$
declare a activities%rowtype; s date; d date; n int := 0; days int[]; last date; hit boolean;
begin
  select * into a from activities where id = p_aid;
  if not found then return; end if;
  s := (a.starts_at at time zone 'Asia/Kolkata')::date;
  if a.repeat_freq = 'none' then
    if s between p_from and p_to then return next s; end if;
    return;
  end if;
  days := case when cardinality(a.repeat_days) > 0 then a.repeat_days else array[extract(isodow from s)::int] end;
  last := least(p_to, coalesce(a.repeat_until, p_to), s + 1500);
  d := s;
  while d <= last loop
    hit := case a.repeat_freq
      when 'daily' then (d - s) % a.repeat_interval = 0
      when 'weekly' then extract(isodow from d)::int = any(days)
                         and ((bo_week_start(d) - bo_week_start(s)) / 7) % a.repeat_interval = 0
      else extract(day from d) = extract(day from s)
           and ((extract(year from d) - extract(year from s)) * 12 + extract(month from d) - extract(month from s))::int % a.repeat_interval = 0
    end;
    if hit then
      n := n + 1;
      if a.repeat_count is not null and n > a.repeat_count then return; end if;
      if d >= p_from then return next d; end if;
    end if;
    d := d + 1;
  end loop;
end $$;

create or replace function public.bo_is_session(p_aid bigint, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bo_occ_dates(p_aid, p_day, p_day))
$$;

create or replace function public.bo_next_session(p_aid bigint, p_from date) returns date
language sql stable security definer set search_path = public as $$
  select min(d) from bo_occ_dates(p_aid, p_from, p_from + 400) d
$$;

-- Consecutive sessions done (skips don't break it; today's undone session doesn't either).
create or replace function public.bo_habit_streak(p_aid bigint, p_uid uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare d date; n int := 0; v_today date := bo_today();
begin
  for d in select x from bo_occ_dates(p_aid, v_today - 400, v_today) x order by x desc loop
    if exists (select 1 from session_skips where activity_id = p_aid and user_id = p_uid and occ_date = d) then continue; end if;
    if exists (select 1 from session_done where activity_id = p_aid and user_id = p_uid and occ_date = d) then
      n := n + 1;
    elsif d = v_today then continue;
    else exit;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.bo_create_plan(p_title text, p_emoji text, p_hobby text, p_starts_at timestamptz,
  p_duration int, p_place text, p_total numeric, p_split text, p_invitees uuid[], p_split_values jsonb,
  p_repeat_freq text, p_repeat_interval int, p_repeat_days int[], p_repeat_until date, p_repeat_count int)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_days int[];
begin
  if coalesce(p_repeat_freq, 'none') not in ('none','daily','weekly','monthly') then raise exception 'pick how it repeats'; end if;
  if p_repeat_until is not null and p_repeat_until < (p_starts_at at time zone 'Asia/Kolkata')::date then
    raise exception 'the end date is before the first session';
  end if;
  v_id := bo_create_activity(p_title, p_emoji, p_hobby, p_starts_at, p_duration, p_place, p_total, p_split, p_invitees,
                             coalesce(p_split_values, '{}'::jsonb));
  select array_agg(distinct x order by x) into v_days from unnest(coalesce(p_repeat_days, '{}')) x where x between 1 and 7;
  update activities set repeat_freq = coalesce(p_repeat_freq, 'none'), repeat_interval = greatest(1, coalesce(p_repeat_interval, 1)),
    repeat_days = coalesce(v_days, '{}'), repeat_until = p_repeat_until, repeat_count = p_repeat_count
  where id = v_id;
  return v_id;
end $$;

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
  delete from xp_events where user_id = v_uid and reason = 'session' and ref = 'sess:' || p_aid || ':' || p_day;
end $$;

create or replace function public.bo_skip_session(p_aid bigint, p_day date, p_skip boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  if not exists (select 1 from activity_people where activity_id = p_aid and user_id = v_uid and status = 'going') then
    raise exception 'join the plan first';
  end if;
  if p_day < bo_today() then raise exception 'pick today or a future session'; end if;
  if not bo_is_session(p_aid, p_day) then raise exception 'no session that day'; end if;
  if p_skip then insert into session_skips values (p_aid, v_uid, p_day) on conflict do nothing;
  else delete from session_skips where activity_id = p_aid and user_id = v_uid and occ_date = p_day; end if;
end $$;

-- Ending a repeating plan keeps its history; a one-off is cancelled.
create or replace function public.bo_cancel_activity(p_aid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a activities%rowtype; r record;
begin
  select * into a from activities where id = p_aid and host_id = bo_uid() and not finalized and not cancelled;
  if not found then raise exception 'only the host can cancel an upcoming plan'; end if;
  if a.repeat_freq <> 'none' and (a.starts_at at time zone 'Asia/Kolkata')::date < bo_today() then
    update activities set repeat_until = bo_today() - 1 where id = p_aid;
  else
    update activities set cancelled = true where id = p_aid;
  end if;
  for r in select user_id from activity_people where activity_id = p_aid and user_id <> a.host_id and status <> 'declined' loop
    perform bo_notify(r.user_id, 'cancel', a.title || case when a.repeat_freq <> 'none' then ' has ended' else ' was cancelled' end, false,
                      jsonb_build_object('activity_id', p_aid));
  end loop;
end $$;

-- Split one session's cost among the people going that day (not skipping).
create or replace function public.bo_process_session(p_aid bigint, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare a activities%rowtype; p record; v_n int; v_sum numeric; v_share numeric; v_hobby bigint;
begin
  insert into session_processed values (p_aid, p_day) on conflict do nothing;
  if not found then return; end if;
  select * into a from activities where id = p_aid;
  if a.total_cost <= 0 then return; end if;
  select count(*), coalesce(sum(coalesce(split_value, 1)), 0) into v_n, v_sum from activity_people ap
   where ap.activity_id = p_aid and ap.status = 'going'
     and not exists (select 1 from session_skips k where k.activity_id = p_aid and k.user_id = ap.user_id and k.occ_date = p_day);
  if v_n = 0 then return; end if;
  for p in select * from activity_people ap where ap.activity_id = p_aid and ap.status = 'going'
             and not exists (select 1 from session_skips k where k.activity_id = p_aid and k.user_id = ap.user_id and k.occ_date = p_day) loop
    v_share := round(case a.split_mode when 'equal' then a.total_cost / v_n
      when 'exact' then coalesce(p.split_value, 0)
      when 'percent' then a.total_cost * coalesce(p.split_value, 0) / 100
      else a.total_cost * coalesce(p.split_value, 1) / nullif(v_sum, 0) end, 2);
    if v_share > 0 then
      insert into session_shares values (p_aid, p_day, p.user_id, a.paid_by, v_share) on conflict do nothing;
      v_hobby := bo_hobby_for_e(p.user_id, a.hobby_name, a.emoji);
      perform bo_spend(p.user_id, v_hobby, v_share, 'activity_share', a.title || ' · ' || to_char(p_day, 'DD Mon'), null, p_aid);
    end if;
  end loop;
end $$;

create or replace function public.bo_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_today date := bo_today(); v_hobby bigint; v_c numeric; v_o numeric; v_from date; d date;
begin
  if not pg_try_advisory_xact_lock(424242) then return; end if;

  for r in select id from profiles loop perform bo_close_user(r.id); end loop;

  for r in select * from activities where not finalized and not cancelled and repeat_freq = 'none'
             and (starts_at at time zone 'Asia/Kolkata')::date <= v_today loop
    perform bo_recompute_shares(r.id);
    declare p record; begin
      for p in select * from activity_people where activity_id = r.id and status = 'going' loop
        if p.share > 0 then
          v_hobby := bo_hobby_for_e(p.user_id, r.hobby_name, r.emoji);
          perform bo_spend(p.user_id, v_hobby, p.share, 'activity_share', r.title, null, r.id);
        end if;
        perform bo_give_xp(p.user_id, 40, 'activity', 'act:' || r.id);
      end loop;
    end;
    update activities set finalized = true where id = r.id;
  end loop;

  -- Repeating plans: each session's cost is split on the day it happens.
  for r in select * from activities where not cancelled and repeat_freq <> 'none' and total_cost > 0
             and (starts_at at time zone 'Asia/Kolkata')::date <= v_today loop
    select coalesce(max(occ_date) + 1, (r.starts_at at time zone 'Asia/Kolkata')::date) into v_from
      from session_processed where activity_id = r.id;
    for d in select x from bo_occ_dates(r.id, v_from, v_today) x loop
      perform bo_process_session(r.id, d);
    end loop;
  end loop;

  for r in select * from subscriptions where status = 'active' and period_end <= v_today loop
    if r.decision = 'continue' then
      update subscriptions set period_end = (period_end + case when period = 'month' then interval '1 month' else interval '1 year' end)::date,
             decision = 'pending', reminded = false where id = r.id;
      perform bo_spend(r.user_id, r.hobby_id, r.amount, 'subscription', r.title || ' renewal', r.id);
    else
      update subscriptions set status = 'ended' where id = r.id;
    end if;
  end loop;
  for r in select * from subscriptions where status = 'active' and decision = 'pending' and not reminded
             and period_end - v_today <= 5 loop
    perform bo_notify(r.user_id, 'renewal', r.title || ' renews on ' || to_char(r.period_end, 'DD Mon') || '. Continue?', false,
                      jsonb_build_object('subscription_id', r.id));
    update subscriptions set reminded = true where id = r.id;
  end loop;

  for r in select * from duels where status = 'active' and end_day < v_today loop
    v_c := bo_used_ratio(r.challenger, r.start_day, r.end_day);
    v_o := bo_used_ratio(r.opponent, r.start_day, r.end_day);
    update duels set status = 'done', c_ratio = v_c, o_ratio = v_o,
      winner = case when v_c < v_o then r.challenger when v_o < v_c then r.opponent else null end
      where id = r.id;
    if v_c <> v_o then
      perform bo_give_xp(case when v_c < v_o then r.challenger else r.opponent end, r.stake, 'duel_win', 'duel:' || r.id);
      perform bo_give_xp(case when v_c < v_o then r.opponent else r.challenger end, -r.stake, 'duel_loss', 'duel:' || r.id);
      perform bo_feed(case when v_c < v_o then r.challenger else r.opponent end, 'duel',
        'won a duel against ' || (select name from profiles where id = case when v_c < v_o then r.opponent else r.challenger end)
        || ' (+' || r.stake || ' XP)', jsonb_build_object('duel_id', r.id));
    else
      perform bo_feed(r.challenger, 'duel', 'tied a duel with ' || (select name from profiles where id = r.opponent), jsonb_build_object('duel_id', r.id));
    end if;
  end loop;

  for r in select * from quests where not settled and week_start + 6 < v_today loop
    if bo_quest_progress(r.week_start) >= r.target then
      update quests set completed = true where week_start = r.week_start;
      declare m record; begin
        for m in select id from profiles where joined_at::date <= r.week_start + 6 loop
          perform bo_give_xp(m.id, 150, 'quest', 'quest:' || r.week_start);
        end loop;
      end;
      perform bo_feed(null, 'quest', 'Squad completed the weekly quest: +150 XP each', jsonb_build_object('week', r.week_start));
    end if;
    update quests set settled = true where week_start = r.week_start;
  end loop;
  perform bo_ensure_quest();

  for r in select id from profiles loop perform bo_check_badges(r.id); end loop;
end $$;

-- Per-plan extras the app needs.
create or replace function public.bo_activity_json(p_aid bigint, p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a activities%rowtype; v_today date := bo_today(); v_rep boolean;
begin
  select * into a from activities where id = p_aid;
  v_rep := a.repeat_freq <> 'none';
  return to_jsonb(a) || jsonb_build_object(
    'people', (select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'status', p.status, 'share', p.share, 'split_value', p.split_value))
               from activity_people p where p.activity_id = a.id),
    'next_date', case when v_rep then bo_next_session(a.id, v_today) else (a.starts_at at time zone 'Asia/Kolkata')::date end,
    'today_session', bo_is_session(a.id, v_today),
    'yesterday_session', v_rep and bo_is_session(a.id, v_today - 1),
    'upcoming', case when v_rep then coalesce((select jsonb_agg(x) from (select x from bo_occ_dates(a.id, v_today, v_today + 60) x limit 4) t), '[]'::jsonb) else '[]'::jsonb end,
    'my_done', coalesce((select jsonb_agg(occ_date order by occ_date desc) from session_done where activity_id = a.id and user_id = p_uid and occ_date >= v_today - 60), '[]'::jsonb),
    'my_skips', coalesce((select jsonb_agg(occ_date order by occ_date) from session_skips where activity_id = a.id and user_id = p_uid and occ_date >= v_today - 1), '[]'::jsonb),
    'done_today', coalesce((select jsonb_agg(user_id) from session_done where activity_id = a.id and occ_date = v_today), '[]'::jsonb),
    'streak', case when v_rep then bo_habit_streak(a.id, p_uid) else 0 end,
    'sessions_done', (select count(*) from session_done where activity_id = a.id and user_id = p_uid)
  );
end $$;

create or replace function public.bo_state() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_today date; me profiles%rowtype; y years%rowtype; c record; w date; res jsonb;
begin
  if v_uid is null then raise exception 'sign in first'; end if;
  perform bo_tick();
  v_today := bo_today();
  select * into me from profiles where id = v_uid;
  if not found then
    return jsonb_build_object('member', false, 'today', v_today, 'has_members', exists (select 1 from profiles));
  end if;
  select * into y from years where user_id = v_uid and v_today between start_date and end_date;
  select * into c from bo_calc(v_uid, v_today);
  w := bo_week_start(v_today);
  res := jsonb_build_object(
    'member', true,
    'today', v_today,
    'now', now(),
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'avatar', me.avatar, 'is_admin', me.is_admin, 'sound', me.sound,
             'tutorial_done', me.tutorial_done, 'goal_name', me.goal_name, 'goal_amount', me.goal_amount, 'joined_at', me.joined_at),
    'invite_code', (select invite_code from app_settings),
    'year', jsonb_build_object('year_no', y.year_no, 'start_date', y.start_date, 'end_date', y.end_date, 'baseline', y.baseline,
             'price', y.price, 'day_no', v_today - y.start_date + 1, 'price_editable', v_today <= y.start_date + 2),
    'calc', jsonb_build_object('allowance', c.allowance, 'raw', c.raw, 'spend_cut', c.spend_cut, 'payback', c.payback,
             'bonus', c.bonus, 'carry_in', c.carry_in, 'baseline', c.baseline),
    'logs_today', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'qty', qty, 'source', source) order by at desc)
             from smoke_logs where user_id = v_uid and day = v_today and not deleted), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(to_jsonb(l) - 'user_id' order by l.day desc) from
             (select * from day_ledger where user_id = v_uid order by day desc limit 30) l), '[]'::jsonb),
    'last_close', (select to_jsonb(l) - 'user_id' from day_ledger l where user_id = v_uid and day = v_today - 1),
    'xp', bo_xp(v_uid),
    'xp_today', coalesce((select sum(amount) from xp_events where user_id = v_uid and day = v_today), 0),
    'xp_log', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'amount', amount, 'reason', reason) order by id desc)
             from (select * from xp_events where user_id = v_uid order by id desc limit 30) x), '[]'::jsonb),
    'not_burned', bo_not_burned(v_uid),
    'year_spend', coalesce((select sum(amount) from expenses where user_id = v_uid and not deleted and spent_on >= y.start_date), 0),
    'members', coalesce((select jsonb_agg(bo_member_summary(id) order by joined_at) from profiles), '[]'::jsonb),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'user_id', user_id, 'at', at, 'kind', kind, 'text', text, 'data', data) order by id desc)
             from (select * from feed order by id desc limit 80) f), '[]'::jsonb),
    'hobbies', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'emoji', h.emoji, 'created_at', h.created_at,
             'spent', coalesce((select sum(amount) from expenses e where e.hobby_id = h.id and not e.deleted), 0)) order by h.created_at)
             from hobbies h where h.user_id = v_uid), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'hobby_id', e.hobby_id, 'amount', e.amount, 'spent_on', e.spent_on,
             'kind', e.kind, 'note', e.note) order by e.id desc)
             from (select * from expenses where user_id = v_uid and not deleted order by id desc limit 60) e), '[]'::jsonb),
    'subs', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id' order by s.period_end) from subscriptions s
             where s.user_id = v_uid and (s.status = 'active' or s.period_end > v_today - 60)), '[]'::jsonb),
    'activities', coalesce((select jsonb_agg(bo_activity_json(a.id, v_uid) order by a.starts_at)
             from activities a where not a.cancelled
               and ((a.repeat_freq = 'none' and a.starts_at > now() - interval '30 days')
                    or (a.repeat_freq <> 'none' and (a.repeat_until is null or a.repeat_until >= v_today - 30)))
               and exists (select 1 from activity_people p where p.activity_id = a.id and p.user_id = v_uid)), '[]'::jsonb),
    'balances', coalesce((select jsonb_agg(jsonb_build_object('user_id', other, 'amount', round(amt, 2))) from (
             select other, sum(amt) amt from (
               select p.user_id other, p.share amt from activities a join activity_people p on p.activity_id = a.id
                 where a.finalized and a.paid_by = v_uid and p.user_id <> v_uid and p.status = 'going'
               union all
               select a.paid_by, -p.share from activities a join activity_people p on p.activity_id = a.id
                 where a.finalized and p.user_id = v_uid and a.paid_by <> v_uid and p.status = 'going'
               union all
               select user_id, share from session_shares where paid_by = v_uid and user_id <> v_uid
               union all
               select paid_by, -share from session_shares where user_id = v_uid and paid_by <> v_uid
               union all
               select to_user, amount from settlements where from_user = v_uid and confirmed
               union all
               select from_user, -amount from settlements where to_user = v_uid and confirmed
             ) t group by other having abs(sum(amt)) >= 0.5) b), '[]'::jsonb),
    'settlements', coalesce((select jsonb_agg(to_jsonb(s) order by s.id desc) from settlements s
             where (s.from_user = v_uid or s.to_user = v_uid) and (not s.confirmed or s.created_at > now() - interval '30 days')), '[]'::jsonb),
    'duels', coalesce((select jsonb_agg(to_jsonb(d) order by d.id desc) from duels d
             where d.status in ('pending', 'active') or d.created_at > now() - interval '14 days'), '[]'::jsonb),
    'quest', (select jsonb_build_object('week_start', q.week_start, 'title', q.title, 'kind', q.kind, 'target', q.target,
             'progress', bo_quest_progress(q.week_start)) from quests q where q.week_start = w),
    'cravings_today', (select count(*) from cravings where user_id = v_uid and day = v_today),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' order by n.id desc)
             from (select * from notifications where user_id = v_uid order by id desc limit 30) n), '[]'::jsonb)
  );
  return res;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
do $$
declare f text;
begin
  foreach f in array array[
    'bo_state()', 'bo_join(text,text,numeric,numeric,text)', 'bo_update_profile(text,text,boolean,text,numeric)',
    'bo_tutorial_done(boolean)', 'bo_set_price(numeric)', 'bo_log(numeric,text)', 'bo_undo_log(bigint)',
    'bo_add_hobby(text,text)', 'bo_add_expense(bigint,numeric,text)', 'bo_delete_expense(bigint)',
    'bo_add_subscription(bigint,text,numeric,text)', 'bo_sub_decide(bigint,text)', 'bo_mark_read()',
    'bo_create_activity(text,text,text,timestamptz,integer,text,numeric,text,uuid[],jsonb)', 'bo_respond(bigint,text)',
    'bo_cancel_activity(bigint)', 'bo_settle(uuid,numeric)', 'bo_confirm_settlement(bigint,boolean)',
    'bo_craving(boolean,text)', 'bo_duel_create(uuid,integer,integer)', 'bo_duel_respond(bigint,boolean)',
    'bo_duel_cancel(bigint)', 'bo_my_tokens()', 'bo_reset_tokens()', 'bo_save_push(text,text,text)',
    'bo_new_invite_code()', 'bo_is_member()',
    'bo_create_plan(text,text,text,timestamptz,integer,text,numeric,text,uuid[],jsonb,text,integer,integer[],date,integer)',
    'bo_session_done(bigint,date)', 'bo_undo_session(bigint,date)', 'bo_skip_session(bigint,date,boolean)']
  loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
