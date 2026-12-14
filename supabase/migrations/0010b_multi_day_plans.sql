alter table public.activities drop constraint if exists activities_duration_min_check;
alter table public.activities add constraint activities_duration_min_check check (duration_min between 15 and 20160);
