-- One call returns everything the app shows. Also tokens, push, grants and the nightly job.

create or replace function public.bo_member_summary(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p profiles%rowtype; y1 years%rowtype; c record; v_today date := bo_today(); v_smoked numeric; v_avg7 numeric; v_n int;
begin
  select * into p from profiles where id = p_uid;
  select * into y1 from years where user_id = p_uid and year_no = 1;
  select * into c from bo_calc(p_uid, v_today);
  select coalesce(sum(qty), 0) into v_smoked from smoke_logs where user_id = p_uid and day = v_today and not deleted;
  select avg(smoked), count(*) into v_avg7, v_n from (select smoked from day_ledger where user_id = p_uid order by day desc limit 7) t;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'avatar', p.avatar, 'is_admin', p.is_admin, 'joined_at', p.joined_at,
    'xp', bo_xp(p_uid), 'streak', bo_streak(p_uid, v_today - 1),
    'baseline', y1.baseline,
    'cut_pct', case when v_n > 0 then round((1 - v_avg7 / y1.baseline) * 100) else null end,
    'today_allowance', c.allowance, 'today_smoked', v_smoked,
    'badges', coalesce((select jsonb_agg(badge order by earned_at) from user_badges where user_id = p_uid), '[]'::jsonb),
    'last_log', (select max(at) from smoke_logs where user_id = p_uid and not deleted)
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
    'activities', coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('people',
             (select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'status', p.status, 'share', p.share, 'split_value', p.split_value))
              from activity_people p where p.activity_id = a.id)) order by a.starts_at)
             from activities a where not a.cancelled and a.starts_at > now() - interval '30 days'
               and exists (select 1 from activity_people p where p.activity_id = a.id and p.user_id = v_uid)), '[]'::jsonb),
    'balances', coalesce((select jsonb_agg(jsonb_build_object('user_id', other, 'amount', round(amt, 2))) from (
             select other, sum(amt) amt from (
               select p.user_id other, p.share amt from activities a join activity_people p on p.activity_id = a.id
                 where a.finalized and a.paid_by = v_uid and p.user_id <> v_uid and p.status = 'going'
               union all
               select a.paid_by, -p.share from activities a join activity_people p on p.activity_id = a.id
                 where a.finalized and p.user_id = v_uid and a.paid_by <> v_uid and p.status = 'going'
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

create or replace function public.bo_my_tokens() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('quicklog', quicklog, 'calendar', calendar) from tokens where user_id = bo_uid()
$$;

create or replace function public.bo_reset_tokens() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := bo_uid();
begin
  update tokens set quicklog = encode(gen_random_bytes(18), 'hex'), calendar = encode(gen_random_bytes(18), 'hex') where user_id = v_uid;
  return bo_my_tokens();
end $$;

create or replace function public.bo_save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = public as $$
  insert into push_subs (user_id, endpoint, p256dh, auth) values (bo_uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
$$;

create or replace function public.bo_new_invite_code() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not (select is_admin from profiles where id = bo_uid()) then raise exception 'admins only'; end if;
  update app_settings set invite_code = encode(gen_random_bytes(6), 'hex') where id = 1;
  return (select invite_code from app_settings);
end $$;

-- Grants: only the app-facing functions are callable by signed-in users.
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
    'bo_new_invite_code()', 'bo_is_member()']
  loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Nightly close just after midnight IST (18:31 UTC).
create extension if not exists pg_cron;
select cron.schedule('bo-nightly-tick', '31 18 * * *', $$select public.bo_tick()$$);
