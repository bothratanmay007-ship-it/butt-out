-- Ask to join: anyone signed in with Google can request; an admin approves in the app.
create table if not exists public.join_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text not null check (length(name) between 1 and 40),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  at timestamptz not null default now(),
  decided_by uuid references public.profiles(id) on delete set null
);
alter table public.join_requests enable row level security;

create or replace function public.bo_request_join(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_email text := auth.jwt() ->> 'email'; v_name text := left(trim(coalesce(p_name, '')), 40); v_cur text;
begin
  if v_uid is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from profiles where id = v_uid) then return 'member'; end if;
  if v_name = '' then raise exception 'Add your name.'; end if;
  select status into v_cur from join_requests where user_id = v_uid;
  if v_cur = 'approved' then return 'approved'; end if;
  if v_cur = 'pending' then return 'pending'; end if;
  insert into join_requests (user_id, email, name, status, at) values (v_uid, v_email, v_name, 'pending', now())
    on conflict (user_id) do update set name = excluded.name, email = excluded.email, status = 'pending', at = now(), decided_by = null;
  insert into notifications (user_id, kind, text, data, push)
    select p.id, 'join_request', v_name || ' wants to join the squad', jsonb_build_object('user_id', v_uid, 'email', v_email), true
      from profiles p where p.is_admin;
  return 'pending';
end $$;

create or replace function public.bo_join_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status', status, 'name', name) from join_requests where user_id = auth.uid()),
                  jsonb_build_object('status', 'none'))
$$;

create or replace function public.bo_join_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', user_id, 'name', name, 'email', email, 'at', at) order by at)
                   from join_requests where status = 'pending'), '[]'::jsonb);
end $$;

create or replace function public.bo_decide_join(p_user uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_admin) then raise exception 'Only the squad admin can approve.'; end if;
  update join_requests set status = case when p_approve then 'approved' else 'declined' end, decided_by = auth.uid()
   where user_id = p_user and status = 'pending';
  if not found then raise exception 'That request was already handled.'; end if;
  update notifications set read = true where kind = 'join_request' and data->>'user_id' = p_user::text;
end $$;

-- Joining: the invite code OR an approved request lets you in.
create or replace function public.bo_join(p_name text, p_avatar text, p_baseline numeric, p_price numeric, p_code text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_uid uuid := auth.uid(); v_first boolean; v_avg int;
begin
  if v_uid is null then raise exception 'sign in first'; end if;
  if exists (select 1 from profiles where id = v_uid) then return; end if;
  v_first := not exists (select 1 from profiles);
  if not v_first and coalesce(p_code, '') <> (select invite_code from app_settings)
     and not exists (select 1 from join_requests where user_id = v_uid and status = 'approved') then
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
end $function$;

revoke execute on function public.bo_request_join(text) from public, anon;
revoke execute on function public.bo_join_status() from public, anon;
revoke execute on function public.bo_join_requests() from public, anon;
revoke execute on function public.bo_decide_join(uuid, boolean) from public, anon;
grant execute on function public.bo_request_join(text) to authenticated;
grant execute on function public.bo_join_status() to authenticated;
grant execute on function public.bo_join_requests() to authenticated;
grant execute on function public.bo_decide_join(uuid, boolean) to authenticated;
