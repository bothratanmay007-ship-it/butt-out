-- Applied 17 Dec 2026 via MCP. Confirming (or vape check-in for) a day in an already-closed week
-- replaces that week's payout. Only weeks from Tue 8 Dec 2026, never the current week.
create or replace function public.bo_resettle_week(p_uid uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare v_ws date := bo_week_start_tue(p_day);
begin
  if v_ws >= bo_week_start_tue(bo_today()) or v_ws < date '2026-12-08' then return; end if;
  delete from xp_events where user_id = p_uid and reason = 'week' and ref = 'week:' || v_ws;
  perform bo_settle_week(p_uid, v_ws);
end $$;
revoke execute on function public.bo_resettle_week(uuid, date) from public, anon, authenticated;
-- Hooks: bo_confirm_day calls bo_resettle_week(v_uid, p_day) before its return;
-- bo_vape_checkin calls bo_resettle_week(v_uid, v_day) after bo_day_xp (patched in place via pg_get_functiondef).
