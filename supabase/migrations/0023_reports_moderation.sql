-- Moderators are added by hand: insert into public.moderators values ('<user uuid>');
create table public.moderators (user_id uuid primary key references public.profiles(id) on delete cascade);
alter table public.moderators enable row level security;
revoke all on public.moderators from anon, authenticated;

create function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_satisfied() and exists (select 1 from public.moderators where user_id = auth.uid());
$$;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'banned')),
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id)
);
-- One open report per pair, so one person cannot flood the queue.
create unique index reports_one_open on public.reports (reporter_id, reported_id) where status = 'open';
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (reported_id, reason) on public.reports to authenticated;
create policy reports_insert_own on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select_moderator on public.reports for select to authenticated using (public.is_moderator());
