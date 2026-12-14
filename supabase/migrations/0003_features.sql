-- Membership, logging, hobbies, subscriptions, activities, settle-up, cravings, duels, quests, badges, tick.

create or replace function public.bo_join(p_name text, p_avatar text, p_baseline numeric, p_price numeric, p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_first boolean; v_avg int;
begin
  if v_uid is null then raise exception 'sign in first'; end if;
  if exists (select 1 from profiles where id = v_uid) then return; end if;
  v_first := not exists (select 1 from profiles);
  if not v_first and coalesce(p_code, '') <> (select invite_code from app_settings) then
    raise exception 'invalid invite link' using errcode = '42501';
  end if;
  if p_baseline is null or p_baseline <= 0 or p_baseline > 100 then raise exception 'cigs per day must be 0.5 to 100'; end if;
  if p_price is null or p_price <= 0 or p_price > 1000 then raise exception 'price must be 1 to 1000'; end if;
  select coalesce(round(avg(bo_xp(id))), 0)::int into v_avg from profiles;
  insert into profiles (id, name, avatar, is_admin) values (v_uid, trim(p_name), coalesce(nullif(p_avatar, ''), '🔥'), v_first);
  insert into years (user_id, year_no, start_date, end_date, baseline, price, starting_xp)
    values (v_uid, 1, bo_today(), bo_today() + 364, p_baseline, p_price, v_avg);
  insert into tokens (user_id) values (v_uid);
  perform bo_feed(v_uid, 'join', 'joined the squad' || case when v_avg > 0 then ' with ' || v_avg || ' XP' else '' end, '{}');
end $$;

create or replace function public.bo_update_profile(p_name text, p_avatar text, p_sound boolean, p_goal_name text, p_goal_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  update profiles set name = coalesce(nullif(trim(p_name), ''), name), avatar = coalesce(nullif(p_avatar, ''), avatar),
    sound = coalesce(p_sound, sound), goal_name = nullif(trim(p_goal_name), ''),
    goal_amount = case when p_goal_amount > 0 then p_goal_amount else null end
  where id = v_uid;
end $$;

create or replace function public.bo_tutorial_done(p_done boolean default true) returns void
language sql security definer set search_path = public as $$
  update profiles set tutorial_done = p_done where id = bo_uid()
$$;

-- Price can change only in the first 3 days of a year (it is locked for the rest).
create or replace function public.bo_set_price(p_price numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  if p_price <= 0 or p_price > 1000 then raise exception 'price must be 1 to 1000'; end if;
  update years set price = p_price
   where user_id = v_uid and bo_today() between start_date and least(end_date, start_date + 2);
  if not found then raise exception 'price is locked until your next year starts'; end if;
end $$;

create or replace function public.bo_log(p_qty numeric, p_source text default 'app') returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint;
begin
  if p_qty not in (0.5, 1) then raise exception 'log 1 or 0.5'; end if;
  insert into smoke_logs (user_id, day, qty, source) values (v_uid, bo_today(), p_qty, coalesce(p_source, 'app'))
    returning id into v_id;
  perform bo_feed(v_uid, 'log', case when p_qty = 1 then 'logged 1' else 'logged ½' end, jsonb_build_object('log_id', v_id, 'qty', p_qty));
  return v_id;
end $$;

create or replace function public.bo_undo_log(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  update smoke_logs set deleted = true where id = p_id and user_id = v_uid and day = bo_today() and not deleted;
  if not found then raise exception 'only today''s logs can be undone'; end if;
  delete from feed where kind = 'log' and (data->>'log_id')::bigint = p_id;
end $$;

-- Hobbies and spending ---------------------------------------------------------------
create or replace function public.bo_add_hobby(p_name text, p_emoji text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint;
begin
  insert into hobbies (user_id, name, emoji) values (v_uid, trim(p_name), coalesce(nullif(p_emoji, ''), '✨'))
    on conflict (user_id, name) do update set emoji = excluded.emoji returning id into v_id;
  return v_id;
end $$;

create or replace function public.bo_hobby_for(p_uid uuid, p_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  select id into v_id from hobbies where user_id = p_uid and lower(name) = lower(trim(p_name));
  if v_id is null then insert into hobbies (user_id, name) values (p_uid, trim(p_name)) returning id into v_id; end if;
  return v_id;
end $$;

create or replace function public.bo_spend(p_uid uuid, p_hobby bigint, p_amount numeric, p_kind text, p_note text,
                                           p_sub bigint default null, p_act bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_h hobbies%rowtype;
begin
  select * into v_h from hobbies where id = p_hobby and user_id = p_uid;
  if not found then raise exception 'pick one of your hobbies'; end if;
  insert into expenses (user_id, hobby_id, amount, spent_on, kind, note, subscription_id, activity_id)
    values (p_uid, p_hobby, p_amount, bo_today(), p_kind, nullif(trim(p_note), ''), p_sub, p_act) returning id into v_id;
  if bo_give_xp(p_uid, 25, 'new_hobby', 'hobby:' || p_hobby) then
    perform bo_feed(p_uid, 'hobby', 'started a new hobby: ' || v_h.emoji || ' ' || v_h.name, jsonb_build_object('hobby', v_h.name));
  end if;
  perform bo_feed(p_uid, 'spend', 'put ₹' || to_char(p_amount, 'FM9,99,99,990') || ' into ' || v_h.emoji || ' ' || v_h.name
                  || coalesce(' (' || nullif(trim(p_note), '') || ')', ''), jsonb_build_object('amount', p_amount, 'expense_id', v_id));
  return v_id;
end $$;

create or replace function public.bo_add_expense(p_hobby bigint, p_amount numeric, p_note text) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'enter an amount'; end if;
  return bo_spend(bo_uid(), p_hobby, p_amount, 'one_time', p_note);
end $$;

create or replace function public.bo_delete_expense(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  update expenses set deleted = true
   where id = p_id and user_id = v_uid and spent_on = bo_today() and kind = 'one_time' and not deleted;
  if not found then raise exception 'only today''s one-time spends can be deleted'; end if;
  delete from feed where kind = 'spend' and (data->>'expense_id')::bigint = p_id;
end $$;

create or replace function public.bo_add_subscription(p_hobby bigint, p_title text, p_amount numeric, p_period text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'enter an amount'; end if;
  if p_period not in ('month', 'year') then raise exception 'monthly or yearly'; end if;
  insert into subscriptions (user_id, hobby_id, title, amount, period, started_on, period_end)
    values (v_uid, p_hobby, trim(p_title), p_amount, p_period, bo_today(),
            (bo_today() + case when p_period = 'month' then interval '1 month' else interval '1 year' end)::date)
    returning id into v_id;
  perform bo_spend(v_uid, p_hobby, p_amount, 'subscription', p_title, v_id);
  return v_id;
end $$;

create or replace function public.bo_sub_decide(p_id bigint, p_decision text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_decision not in ('continue', 'stop') then raise exception 'continue or stop'; end if;
  update subscriptions set decision = p_decision where id = p_id and user_id = bo_uid() and status = 'active';
  if not found then raise exception 'subscription not found'; end if;
end $$;

-- Notifications ---------------------------------------------------------------------
create or replace function public.bo_notify(p_uid uuid, p_kind text, p_text text, p_push boolean, p_data jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, text, push, data) values (p_uid, p_kind, p_text, p_push, p_data)
$$;

create or replace function public.bo_mark_read() returns void
language sql security definer set search_path = public as $$
  update notifications set read = true where user_id = bo_uid() and not read
$$;

-- Activities --------------------------------------------------------------------------
create or replace function public.bo_recompute_shares(p_aid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a activities%rowtype; v_n int; v_sum numeric;
begin
  select * into a from activities where id = p_aid;
  update activity_people set share = 0 where activity_id = p_aid and status <> 'going';
  if a.total_cost = 0 then update activity_people set share = 0 where activity_id = p_aid; return; end if;
  select count(*), coalesce(sum(coalesce(split_value, 1)), 0) into v_n, v_sum
    from activity_people where activity_id = p_aid and status = 'going';
  if v_n = 0 then return; end if;
  update activity_people set share = round(case a.split_mode
      when 'equal' then a.total_cost / v_n
      when 'exact' then coalesce(split_value, 0)
      when 'percent' then a.total_cost * coalesce(split_value, 0) / 100
      else a.total_cost * coalesce(split_value, 1) / nullif(v_sum, 0) end, 2)
   where activity_id = p_aid and status = 'going';
end $$;

create or replace function public.bo_create_activity(p_title text, p_emoji text, p_hobby text, p_starts_at timestamptz,
  p_duration int, p_place text, p_total numeric, p_split text, p_invitees uuid[], p_split_values jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint; v_p uuid; v_name text;
begin
  if p_starts_at < now() - interval '1 hour' then raise exception 'pick a time in the future'; end if;
  insert into activities (host_id, title, emoji, hobby_name, starts_at, duration_min, place, total_cost, split_mode, paid_by)
    values (v_uid, trim(p_title), coalesce(nullif(p_emoji, ''), '🎯'), trim(p_hobby), p_starts_at, coalesce(p_duration, 120),
            nullif(trim(p_place), ''), coalesce(p_total, 0), coalesce(p_split, 'equal'), v_uid)
    returning id into v_id;
  insert into activity_people (activity_id, user_id, status, split_value)
    values (v_id, v_uid, 'going', (p_split_values->>v_uid::text)::numeric);
  select name into v_name from profiles where id = v_uid;
  foreach v_p in array coalesce(p_invitees, '{}') loop
    if v_p <> v_uid and exists (select 1 from profiles where id = v_p) then
      insert into activity_people (activity_id, user_id, status, split_value)
        values (v_id, v_p, 'invited', (p_split_values->>v_p::text)::numeric) on conflict do nothing;
      perform bo_notify(v_p, 'invite', v_name || ' invited you to ' || trim(p_title) || ', '
        || to_char(p_starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MIam'), true, jsonb_build_object('activity_id', v_id));
    end if;
  end loop;
  perform bo_recompute_shares(v_id);
  perform bo_feed(v_uid, 'plan', 'planned ' || coalesce(nullif(p_emoji, ''), '🎯') || ' ' || trim(p_title), jsonb_build_object('activity_id', v_id));
  return v_id;
end $$;

create or replace function public.bo_respond(p_aid bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); a activities%rowtype; v_name text;
begin
  if p_status not in ('going', 'declined') then raise exception 'going or declined'; end if;
  select * into a from activities where id = p_aid and not cancelled and not finalized;
  if not found then raise exception 'this plan is closed'; end if;
  update activity_people set status = p_status where activity_id = p_aid and user_id = v_uid;
  if not found then raise exception 'you are not invited'; end if;
  perform bo_recompute_shares(p_aid);
  select name into v_name from profiles where id = v_uid;
  if p_status = 'going' and a.host_id <> v_uid then
    perform bo_notify(a.host_id, 'accept', v_name || ' is in for ' || a.title, true, jsonb_build_object('activity_id', p_aid));
  end if;
end $$;

create or replace function public.bo_cancel_activity(p_aid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a activities%rowtype; r record;
begin
  select * into a from activities where id = p_aid and host_id = bo_uid() and not finalized and not cancelled;
  if not found then raise exception 'only the host can cancel an upcoming plan'; end if;
  update activities set cancelled = true where id = p_aid;
  for r in select user_id from activity_people where activity_id = p_aid and user_id <> a.host_id and status <> 'declined' loop
    perform bo_notify(r.user_id, 'cancel', a.title || ' was cancelled', false, jsonb_build_object('activity_id', p_aid));
  end loop;
end $$;

-- Settle-up -------------------------------------------------------------------------
create or replace function public.bo_settle(p_to uuid, p_amount numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_name text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'enter an amount'; end if;
  if not exists (select 1 from profiles where id = p_to) or p_to = v_uid then raise exception 'pick a friend'; end if;
  insert into settlements (from_user, to_user, amount) values (v_uid, p_to, round(p_amount, 2));
  select name into v_name from profiles where id = v_uid;
  perform bo_notify(p_to, 'settle', v_name || ' says they paid you ₹' || to_char(p_amount, 'FM9,99,99,990') || '. Confirm?', true, '{}');
end $$;

create or replace function public.bo_confirm_settlement(p_id bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s settlements%rowtype;
begin
  select * into s from settlements where id = p_id and to_user = bo_uid() and not confirmed;
  if not found then raise exception 'nothing to confirm'; end if;
  if p_ok then update settlements set confirmed = true where id = p_id;
  else delete from settlements where id = p_id; end if;
end $$;

-- Cravings --------------------------------------------------------------------------
create or replace function public.bo_craving(p_beaten boolean, p_game text) returns int
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_games int; v_beaten int; v_xp int := 0; v_id bigint;
begin
  select count(*) filter (where game is not null), count(*) filter (where beaten) into v_games, v_beaten
    from cravings where user_id = v_uid and day = bo_today();
  insert into cravings (user_id, day, beaten, game) values (v_uid, bo_today(), p_beaten, nullif(p_game, '')) returning id into v_id;
  if nullif(p_game, '') is not null and v_games < 3 then
    perform bo_give_xp(v_uid, 10, 'game', 'craving:' || v_id); v_xp := v_xp + 10;
  end if;
  if p_beaten and v_beaten < 3 then
    perform bo_give_xp(v_uid, 10, 'craving', 'beat:' || v_id); v_xp := v_xp + 10;
  end if;
  if p_beaten then perform bo_feed(v_uid, 'craving', 'beat a craving', '{}'); end if;
  return v_xp;
end $$;

-- Duels -----------------------------------------------------------------------------
create or replace function public.bo_duel_create(p_opponent uuid, p_stake int, p_days int) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); v_id bigint; v_name text;
begin
  if bo_xp(v_uid) < p_stake then raise exception 'you need % XP to stake that', p_stake; end if;
  if exists (select 1 from duels where status in ('pending', 'active')
             and ((challenger = v_uid and opponent = p_opponent) or (challenger = p_opponent and opponent = v_uid))) then
    raise exception 'you already have an open duel with them';
  end if;
  insert into duels (challenger, opponent, stake, days) values (v_uid, p_opponent, p_stake, p_days) returning id into v_id;
  select name into v_name from profiles where id = v_uid;
  perform bo_notify(p_opponent, 'duel', v_name || ' challenged you to a ' || p_days || '-day duel for ' || p_stake || ' XP', false,
                    jsonb_build_object('duel_id', v_id));
  return v_id;
end $$;

create or replace function public.bo_duel_respond(p_id bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid(); d duels%rowtype; v_a text; v_b text;
begin
  select * into d from duels where id = p_id and opponent = v_uid and status = 'pending';
  if not found then raise exception 'no duel waiting'; end if;
  if not p_accept then update duels set status = 'declined' where id = p_id; return; end if;
  if bo_xp(v_uid) < d.stake then raise exception 'you need % XP to accept', d.stake; end if;
  update duels set status = 'active', start_day = bo_today() + 1, end_day = bo_today() + d.days where id = p_id;
  select name into v_a from profiles where id = d.challenger;
  select name into v_b from profiles where id = d.opponent;
  perform bo_feed(v_uid, 'duel', 'accepted ' || v_a || '''s duel: ' || d.stake || ' XP, ' || d.days || ' day' ||
                  case when d.days > 1 then 's' else '' end || ' from tomorrow', jsonb_build_object('duel_id', p_id));
end $$;

create or replace function public.bo_duel_cancel(p_id bigint) returns void
language sql security definer set search_path = public as $$
  update duels set status = 'cancelled' where id = p_id and challenger = bo_uid() and status = 'pending'
$$;

-- Ratio of allowance used over a window; lower is better.
create or replace function public.bo_used_ratio(p_uid uuid, p_from date, p_to date) returns numeric
language sql stable security definer set search_path = public as $$
  select case when coalesce(sum(allowance), 0) = 0 then case when coalesce(sum(smoked), 0) = 0 then 0 else 99 end
              else sum(smoked) / sum(allowance) end
  from day_ledger where user_id = p_uid and day between p_from and p_to
$$;

-- Quests ----------------------------------------------------------------------------
create or replace function public.bo_week_start(p_day date) returns date
language sql immutable as $$ select p_day - (extract(isodow from p_day)::int - 1) $$;

create or replace function public.bo_quest_progress(p_week date) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare q quests%rowtype; v numeric;
begin
  select * into q from quests where week_start = p_week;
  if not found then return 0; end if;
  if q.kind = 'clean_days' then
    select count(*) into v from day_ledger where day between p_week and p_week + 6 and over = 0;
  elsif q.kind = 'activities' then
    select count(*) into v from activities a where a.finalized and not a.cancelled
      and (a.starts_at at time zone 'Asia/Kolkata')::date between p_week and p_week + 6
      and (select count(*) from activity_people p where p.activity_id = a.id and p.status = 'going') >= 2;
  else
    select count(*) into v from cravings where beaten and day between p_week and p_week + 6;
  end if;
  return v;
end $$;

create or replace function public.bo_ensure_quest() returns void
language plpgsql security definer set search_path = public as $$
declare w date := bo_week_start(bo_today()); n int; k int;
begin
  if exists (select 1 from quests where week_start = w) then return; end if;
  select greatest(count(*), 1) into n from profiles;
  k := (extract(week from w)::int) % 3;
  insert into quests (week_start, kind, title, target) values (w,
    case k when 0 then 'clean_days' when 1 then 'activities' else 'cravings' end,
    case k when 0 then 'Squad clean days: everyone within allowance 5 days this week'
           when 1 then 'Do 3 group plans together this week'
           else 'Beat ' || n * 3 || ' cravings as a squad this week' end,
    case k when 0 then n * 5 when 1 then 3 else n * 3 end)
  on conflict do nothing;
end $$;

-- Badges ----------------------------------------------------------------------------
create or replace function public.bo_award(p_uid uuid, p_badge text, p_label text, p_xp int) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into user_badges (user_id, badge) values (p_uid, p_badge) on conflict do nothing;
  if found then
    perform bo_give_xp(p_uid, p_xp, 'badge', 'badge:' || p_badge);
    perform bo_feed(p_uid, 'badge', 'earned the ' || p_label || ' badge', jsonb_build_object('badge', p_badge));
  end if;
end $$;

create or replace function public.bo_not_burned(p_uid uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum((y.baseline - l.smoked) * y.price), 0)
  from day_ledger l join years y on y.user_id = l.user_id and y.year_no = 1
  where l.user_id = p_uid
$$;

create or replace function public.bo_check_badges(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_base numeric; v_last numeric;
begin
  if exists (select 1 from day_ledger where user_id = p_uid and over = 0) then perform bo_award(p_uid, 'first_clean', 'First Clean Day', 50); end if;
  if exists (select 1 from day_ledger where user_id = p_uid and smoked = 0) then perform bo_award(p_uid, 'zero_day', 'Zero Day', 200); end if;
  if bo_streak(p_uid, bo_today() - 1) >= 7 then perform bo_award(p_uid, 'streak_7', 'Week of Fire', 100); end if;
  if bo_streak(p_uid, bo_today() - 1) >= 30 then perform bo_award(p_uid, 'streak_30', 'Month of Fire', 500); end if;
  if (select count(distinct hobby_id) from expenses where user_id = p_uid and not deleted) >= 1 then perform bo_award(p_uid, 'first_hobby', 'New Hobby', 50); end if;
  if (select count(distinct hobby_id) from expenses where user_id = p_uid and not deleted) >= 5 then perform bo_award(p_uid, 'five_hobbies', 'Renaissance', 200); end if;
  if (select count(*) from activity_people p join activities a on a.id = p.activity_id
      where p.user_id = p_uid and p.status = 'going' and a.finalized) >= 3 then perform bo_award(p_uid, 'social', 'Squad Goals', 100); end if;
  if (select count(*) from cravings where user_id = p_uid and beaten) >= 10 then perform bo_award(p_uid, 'craving_10', 'Craving Crusher', 100); end if;
  if exists (select 1 from duels where winner = p_uid) then perform bo_award(p_uid, 'duel_winner', 'Duelist', 100); end if;
  select baseline into v_base from years where user_id = p_uid and year_no = 1;
  select allowance into v_last from day_ledger where user_id = p_uid order by day desc limit 1;
  if v_last is not null and v_last <= v_base / 2 then perform bo_award(p_uid, 'halfway', 'Halfway There', 500); end if;
  if bo_not_burned(p_uid) >= 10000 then perform bo_award(p_uid, 'saver_10k', '₹10k Not Burned', 300); end if;
end $$;

-- Tick: everything time-based. Safe to run any number of times. -------------------
create or replace function public.bo_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_today date := bo_today(); v_hobby bigint; v_c numeric; v_o numeric;
begin
  if not pg_try_advisory_xact_lock(424242) then return; end if;

  for r in select id from profiles loop perform bo_close_user(r.id); end loop;

  -- Plans reach their day: shares become expenses, goers get XP.
  for r in select * from activities where not finalized and not cancelled
             and (starts_at at time zone 'Asia/Kolkata')::date <= v_today loop
    perform bo_recompute_shares(r.id);
    declare p record; begin
      for p in select * from activity_people where activity_id = r.id and status = 'going' loop
        if p.share > 0 then
          v_hobby := bo_hobby_for(p.user_id, r.hobby_name);
          perform bo_spend(p.user_id, v_hobby, p.share, 'activity_share', r.title, null, r.id);
        end if;
        perform bo_give_xp(p.user_id, 40, 'activity', 'act:' || r.id);
      end loop;
    end;
    update activities set finalized = true where id = r.id;
  end loop;

  -- Subscriptions: renew, end, remind.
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

  -- Duels whose window is fully closed.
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

  -- Quests: settle finished weeks, start this one.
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
