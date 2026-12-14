-- Google Calendar-style plans: description, all-day, attachments (files or links).
alter table public.activities add column if not exists description text check (description is null or length(description) <= 2000);
alter table public.activities add column if not exists all_day boolean not null default false;
alter table public.activities add column if not exists attachments jsonb not null default '[]'::jsonb;

create or replace function public.bo_clean_attachments(p jsonb) returns jsonb
language plpgsql immutable as $$
declare out jsonb := '[]'::jsonb; e jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' then return '[]'::jsonb; end if;
  if jsonb_array_length(p) > 10 then raise exception 'Up to 10 attachments.'; end if;
  for e in select * from jsonb_array_elements(p) loop
    if coalesce(e->>'url', '') !~ '^https://' then raise exception 'Attachments need an https link.'; end if;
    out := out || jsonb_build_array(jsonb_build_object(
      'name', left(coalesce(nullif(trim(e->>'name'), ''), e->>'url'), 120),
      'url', left(e->>'url', 1000),
      'kind', case when e->>'kind' = 'file' then 'file' else 'link' end,
      'mime', left(coalesce(e->>'mime', ''), 80)));
  end loop;
  return out;
end $$;

-- Same as bo_create_plan plus the calendar extras.
create or replace function public.bo_create_plan2(
  p_title text, p_emoji text, p_hobby text, p_starts_at timestamptz, p_duration integer, p_place text,
  p_total numeric, p_split text, p_invitees uuid[], p_split_values jsonb,
  p_repeat_freq text, p_repeat_interval integer, p_repeat_days integer[], p_repeat_until date, p_repeat_count integer,
  p_description text, p_all_day boolean, p_attachments jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  v_id := bo_create_plan(p_title, p_emoji, p_hobby, p_starts_at, p_duration, p_place, p_total, p_split, p_invitees, p_split_values,
                         p_repeat_freq, p_repeat_interval, p_repeat_days, p_repeat_until, p_repeat_count);
  update activities set description = nullif(trim(coalesce(p_description, '')), ''), all_day = coalesce(p_all_day, false),
         attachments = bo_clean_attachments(p_attachments)
   where id = v_id;
  return v_id;
end $$;

-- Host edits description and attachments after creating.
create or replace function public.bo_plan_extras(p_aid bigint, p_description text, p_attachments jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from activities where id = p_aid and host_id = auth.uid()) then raise exception 'Only the host can edit this plan.'; end if;
  update activities set description = nullif(trim(coalesce(p_description, '')), ''), attachments = bo_clean_attachments(p_attachments) where id = p_aid;
end $$;

revoke execute on function public.bo_create_plan2(text,text,text,timestamptz,integer,text,numeric,text,uuid[],jsonb,text,integer,integer[],date,integer,text,boolean,jsonb) from public, anon;
revoke execute on function public.bo_plan_extras(bigint,text,jsonb) from public, anon;
grant execute on function public.bo_create_plan2(text,text,text,timestamptz,integer,text,numeric,text,uuid[],jsonb,text,integer,integer[],date,integer,text,boolean,jsonb) to authenticated;
grant execute on function public.bo_plan_extras(bigint,text,jsonb) to authenticated;

-- File attachments: public-read bucket with unguessable paths; squad members upload into their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plan-files', 'plan-files', true, 10485760,
        array['image/jpeg','image/png','image/webp','image/heic','image/gif','application/pdf','text/plain',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/msword','application/vnd.ms-excel'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "bo members upload plan files" on storage.objects for insert to authenticated
  with check (bucket_id = 'plan-files' and (storage.foldername(name))[1] = auth.uid()::text
              and exists (select 1 from public.profiles where id = auth.uid()));
