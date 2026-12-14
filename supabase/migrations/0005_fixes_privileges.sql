-- Applied 14 Dec 2026. bo_selftest dropped; bo_tick now uses bo_hobby_for_e.
-- 1) New functions are not executable by anon/authenticated unless granted.
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
drop function if exists public.bo_selftest();

-- 2) Hobbies auto-created from a plan keep the plan's emoji.
create or replace function public.bo_hobby_for_e(p_uid uuid, p_name text, p_emoji text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  select id into v_id from hobbies where user_id = p_uid and lower(name) = lower(trim(p_name));
  if v_id is null then
    insert into hobbies (user_id, name, emoji) values (p_uid, trim(p_name), coalesce(nullif(p_emoji, ''), '✨')) returning id into v_id;
  end if;
  return v_id;
end $$;
revoke execute on function public.bo_hobby_for_e(uuid, text, text) from public, anon, authenticated;
-- then: in bo_tick(), replace  bo_hobby_for(p.user_id, r.hobby_name)  with  bo_hobby_for_e(p.user_id, r.hobby_name, r.emoji)
