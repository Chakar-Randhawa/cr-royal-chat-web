-- One row per call, written by the caller. answered_at null = not answered.
create table public.call_history (
  id uuid primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  caller_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  media_type text not null check (media_type in ('audio', 'video')),
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index idx_call_history_room on public.call_history (room_id, started_at desc);
alter table public.call_history enable row level security;
revoke all on public.call_history from anon, authenticated;
grant select on public.call_history to authenticated;
grant insert (id, room_id, media_type) on public.call_history to authenticated;
grant update (answered_at, ended_at) on public.call_history to authenticated;

create policy call_history_select on public.call_history for select to authenticated
  using (public.is_room_participant(room_id));
create policy call_history_insert on public.call_history for insert to authenticated
  with check (caller_id = auth.uid() and public.is_room_participant(room_id));
create policy call_history_update on public.call_history for update to authenticated
  using (caller_id = auth.uid()) with check (caller_id = auth.uid());
