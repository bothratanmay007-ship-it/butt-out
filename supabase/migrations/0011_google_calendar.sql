-- Direct Google Calendar sync: each person connects once (Google sign-in), BO writes plans into a "BO Plans" calendar.
create extension if not exists pg_net with schema extensions;

create table if not exists public.gcal_links (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  google_email text,
  refresh_token text not null,
  calendar_id text,
  connected_at timestamptz not null default now(),
  last_sync timestamptz,
  last_error text
);
create table if not exists public.gcal_events (
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id bigint not null,
  google_event_id text not null,
  hash text not null,
  primary key (user_id, activity_id)
);
create table if not exists public.gcal_states (
  nonce text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Service role only: no policies, so the app can't read tokens.
alter table public.gcal_links enable row level security;
alter table public.gcal_events enable row level security;
alter table public.gcal_states enable row level security;

-- Start a connection: a one-time code that ties Google's reply back to this person (valid 15 minutes).
create or replace function public.bo_gcal_start() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_nonce text := encode(gen_random_bytes(18), 'hex');
begin
  if v_uid is null or not exists (select 1 from profiles where id = v_uid) then raise exception 'Join the squad first.'; end if;
  delete from gcal_states where user_id = v_uid or created_at < now() - interval '15 minutes';
  insert into gcal_states (nonce, user_id) values (v_nonce, v_uid);
  return v_nonce;
end $$;

create or replace function public.bo_gcal_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('connected', true, 'email', google_email, 'last_sync', last_sync, 'last_error', last_error)
                   from gcal_links where user_id = auth.uid()), jsonb_build_object('connected', false))
$$;

revoke execute on function public.bo_gcal_start() from public, anon;
revoke execute on function public.bo_gcal_status() from public, anon;
grant execute on function public.bo_gcal_start() to authenticated;
grant execute on function public.bo_gcal_status() to authenticated;

-- Backup sync every 15 minutes, so changes made by someone else (a host editing or cancelling) reach everyone.
select cron.schedule('bo-gcal-sync', '*/15 * * * *',
  $$select net.http_post(url := 'https://cprvriofpklytbjpxujn.supabase.co/functions/v1/gcal/sync', body := '{}'::jsonb, headers := '{"content-type":"application/json"}'::jsonb)$$);
