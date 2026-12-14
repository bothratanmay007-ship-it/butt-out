-- Quit date (tracker only; does not change the allowance) + raw history for the Stats screen.
alter table public.profiles add column if not exists quit_date date;
alter table public.profiles add column if not exists quit_set_on date;
alter table public.profiles add column if not exists quit_first date;

-- Set or move your quit date.
-- First time: +50 XP. Earlier: +25 XP (once per date). Later: -100 XP and the squad sees it.
create or replace function public.bo_set_quit_date(p_date date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_old date; v_today date := bo_today(); v_name text;
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid) then raise exception 'Join the squad first.'; end if;
  if p_date is null or p_date <= v_today then raise exception 'Pick a date after today.'; end if;
  if p_date > v_today + 730 then raise exception 'Pick a date within the next two years.'; end if;
  select quit_date, name into v_old, v_name from profiles where id = v_uid;
  if v_old = p_date then return jsonb_build_object('change', 'same', 'xp', 0); end if;

  if v_old is null then
    update profiles set quit_date = p_date, quit_set_on = v_today, quit_first = coalesce(quit_first, p_date) where id = v_uid;
    perform bo_give_xp(v_uid, 50, 'quit_set', 'quit_set');
    perform bo_feed(v_uid, 'quit', v_name || ' set a quit date: ' || to_char(p_date, 'DD Mon YYYY') || ' 🎯', jsonb_build_object('date', p_date));
    return jsonb_build_object('change', 'set', 'xp', 50);
  elsif p_date < v_old then
    update profiles set quit_date = p_date where id = v_uid;
    perform bo_give_xp(v_uid, 25, 'quit_earlier', 'quit_earlier:' || p_date);
    perform bo_feed(v_uid, 'quit', v_name || ' pulled their quit date in to ' || to_char(p_date, 'DD Mon') || ' 💪', jsonb_build_object('date', p_date, 'from', v_old));
    return jsonb_build_object('change', 'earlier', 'xp', 25);
  else
    update profiles set quit_date = p_date where id = v_uid;
    perform bo_give_xp(v_uid, -100, 'quit_later', 'quit_later:' || p_date || ':' || extract(epoch from now())::bigint);
    perform bo_feed(v_uid, 'quit', v_name || ' pushed their quit date back to ' || to_char(p_date, 'DD Mon') || ' (−' || (p_date - v_old) || ' days, −100 XP)', jsonb_build_object('date', p_date, 'from', v_old));
    return jsonb_build_object('change', 'later', 'xp', -100);
  end if;
end $$;

-- Everything the Stats screen needs in one call: squad quit dates + my raw history.
create or replace function public.bo_insights()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_from date := bo_today() - 120;
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid) then raise exception 'Join the squad first.'; end if;
  return jsonb_build_object(
    'today', bo_today(),
    'quit', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'quit_date', p.quit_date, 'quit_set_on', p.quit_set_on, 'quit_first', p.quit_first))
                      from profiles p), '[]'::jsonb),
    'logs', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'day', l.day, 'qty', l.qty) order by l.at)
                      from smoke_logs l where l.user_id = v_uid and not l.deleted and l.day >= v_from), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'allowance', d.allowance, 'smoked', d.smoked, 'xp', d.xp, 'confirmed', d.confirmed) order by d.day)
                        from day_ledger d where d.user_id = v_uid and d.day >= v_from), '[]'::jsonb),
    'xp', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'amount', x.amount, 'reason', x.reason) order by x.at)
                    from xp_events x where x.user_id = v_uid), '[]'::jsonb),
    'cravings', coalesce((select jsonb_agg(jsonb_build_object('at', c.at, 'beaten', c.beaten) order by c.at)
                          from cravings c where c.user_id = v_uid and c.day >= v_from), '[]'::jsonb)
  );
end $$;

revoke execute on function public.bo_set_quit_date(date) from public, anon;
revoke execute on function public.bo_insights() from public, anon;
grant execute on function public.bo_set_quit_date(date) to authenticated;
grant execute on function public.bo_insights() to authenticated;
