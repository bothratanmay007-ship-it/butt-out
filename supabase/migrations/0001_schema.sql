-- Butt Out: core schema. All writes go through SECURITY DEFINER functions (see 0002+).
create extension if not exists pgcrypto;

create table public.app_settings (
  id int primary key default 1 check (id = 1),
  invite_code text not null default encode(gen_random_bytes(6), 'hex'),
  created_at timestamptz not null default now()
);
insert into public.app_settings default values;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  avatar text not null default '🔥',
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  sound boolean not null default true,
  tutorial_done boolean not null default false,
  goal_name text,
  goal_amount numeric check (goal_amount is null or goal_amount > 0)
);

create table public.years (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  year_no int not null,
  start_date date not null,
  end_date date not null,
  baseline numeric not null check (baseline > 0 and baseline <= 100),
  price numeric not null check (price > 0 and price <= 1000),
  starting_xp int not null default 0,
  unique (user_id, year_no)
);

create table public.smoke_logs (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  day date not null,
  qty numeric not null check (qty in (0.5, 1)),
  source text not null default 'app' check (source in ('app','shortcut','android')),
  deleted boolean not null default false
);
create index on public.smoke_logs (user_id, day) where not deleted;

create table public.day_ledger (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  year_id bigint not null references public.years(id) on delete cascade,
  baseline numeric not null,
  spend_cut numeric not null,
  payback numeric not null,
  bonus numeric not null,
  carry_in numeric not null,
  raw numeric not null,
  allowance numeric not null,
  carry numeric not null,
  smoked numeric not null,
  over numeric not null,
  under numeric not null,
  xp int not null default 0,
  primary key (user_id, day)
);

create table public.hobbies (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  emoji text not null default '✨',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.subscriptions (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hobby_id bigint not null references public.hobbies(id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  amount numeric not null check (amount > 0),
  period text not null check (period in ('month','year')),
  started_on date not null,
  period_end date not null,
  decision text not null default 'pending' check (decision in ('pending','continue','stop')),
  status text not null default 'active' check (status in ('active','ended')),
  reminded boolean not null default false
);

create table public.activities (
  id bigserial primary key,
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(title) between 1 and 60),
  emoji text not null default '🎯',
  hobby_name text not null check (length(hobby_name) between 1 and 40),
  starts_at timestamptz not null,
  duration_min int not null default 120 check (duration_min between 15 and 1440),
  place text,
  total_cost numeric not null default 0 check (total_cost >= 0),
  split_mode text not null default 'equal' check (split_mode in ('equal','exact','percent','shares')),
  paid_by uuid references public.profiles(id),
  finalized boolean not null default false,
  cancelled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.activity_people (
  activity_id bigint not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','going','declined')),
  split_value numeric,
  share numeric not null default 0,
  primary key (activity_id, user_id)
);

create table public.expenses (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  hobby_id bigint not null references public.hobbies(id) on delete cascade,
  amount numeric not null check (amount > 0),
  spent_on date not null,
  kind text not null default 'one_time' check (kind in ('one_time','subscription','activity_share')),
  subscription_id bigint references public.subscriptions(id) on delete set null,
  activity_id bigint references public.activities(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index on public.expenses (user_id, spent_on) where not deleted;

create table public.settlements (
  id bigserial primary key,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now(),
  confirmed boolean not null default false,
  check (from_user <> to_user)
);

create table public.xp_events (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  day date not null,
  amount int not null,
  reason text not null,
  ref text
);
create index on public.xp_events (user_id, day);
create unique index xp_events_once on public.xp_events (user_id, reason, ref) where ref is not null;

create table public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);

create table public.duels (
  id bigserial primary key,
  challenger uuid not null references public.profiles(id) on delete cascade,
  opponent uuid not null references public.profiles(id) on delete cascade,
  stake int not null check (stake between 50 and 500),
  days int not null check (days in (1,3,7)),
  start_day date,
  end_day date,
  status text not null default 'pending' check (status in ('pending','active','declined','done','cancelled')),
  winner uuid references public.profiles(id),
  c_ratio numeric,
  o_ratio numeric,
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);

create table public.quests (
  week_start date primary key,
  kind text not null,
  title text not null,
  target numeric not null,
  completed boolean not null default false,
  settled boolean not null default false
);

create table public.cravings (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  day date not null,
  beaten boolean not null,
  game text
);

create table public.feed (
  id bigserial primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  text text not null,
  data jsonb not null default '{}'::jsonb
);
create index on public.feed (at desc);

create table public.notifications (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  text text not null,
  data jsonb not null default '{}'::jsonb,
  push boolean not null default false,
  pushed boolean not null default false,
  read boolean not null default false
);

create table public.push_subs (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.tokens (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  quicklog text not null unique default encode(gen_random_bytes(18), 'hex'),
  calendar text not null unique default encode(gen_random_bytes(18), 'hex')
);

create table public.app_secrets (
  name text primary key,
  value text not null
);

-- RLS: members read group tables; nobody writes directly.
do $$
declare t text;
begin
  foreach t in array array['app_settings','profiles','years','smoke_logs','day_ledger','hobbies','subscriptions',
    'activities','activity_people','expenses','settlements','xp_events','user_badges','duels','quests','cravings',
    'feed','notifications','push_subs','tokens','app_secrets']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public.bo_is_member() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid()) $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','years','smoke_logs','day_ledger','hobbies','subscriptions',
    'activities','activity_people','expenses','settlements','xp_events','user_badges','duels','quests','cravings','feed']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy members_read on public.%I for select to authenticated using (public.bo_is_member())', t);
  end loop;
end $$;

grant select on public.notifications to authenticated;
create policy own_read on public.notifications for select to authenticated using (user_id = auth.uid());

alter publication supabase_realtime add table public.feed;
alter publication supabase_realtime add table public.notifications;
