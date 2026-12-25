-- "Delete for me": hides a message from one user only.
create table public.hidden_messages (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.hidden_messages enable row level security;
revoke all on public.hidden_messages from anon, authenticated;
grant select, insert on public.hidden_messages to authenticated;

create policy hidden_select_own on public.hidden_messages
  for select to authenticated using (user_id = auth.uid());
-- The subquery runs under the caller's RLS, so only visible messages can be hidden.
create policy hidden_insert_own on public.hidden_messages
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.messages m where m.id = message_id)
  );

create or replace function public.get_my_room_list()
returns table (
  room_id uuid,
  other_user_id uuid,
  other_username text,
  other_avatar_color text,
  other_status text,
  last_content text,
  last_created_at timestamptz,
  last_sender_id uuid,
  last_read_status text,
  last_has_media boolean,
  last_is_encrypted boolean,
  last_is_deleted boolean,
  last_has_poll boolean,
  last_media_kind text
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    me.room_id,
    p.id,
    p.username::text,
    p.avatar_color,
    p.status,
    lm.content,
    lm.created_at,
    lm.sender_id,
    lm.read_status,
    coalesce(lm.media_meta is not null, false),
    coalesce(lm.is_encrypted, false),
    coalesce(lm.deleted_at is not null, false),
    coalesce(lm.poll_id is not null, false),
    lm.media_meta ->> 'kind'
  from public.room_participants me
  join public.room_participants other
    on other.room_id = me.room_id
   and other.user_id <> me.user_id
  join public.profiles p
    on p.id = other.user_id
  left join lateral (
    select m.content, m.created_at, m.sender_id, m.read_status, m.media_meta,
           m.is_encrypted, m.deleted_at, m.poll_id
    from public.messages m
    where m.room_id = me.room_id
      and not exists (select 1 from public.hidden_messages h
                      where h.user_id = me.user_id and h.message_id = m.id)
    order by m.created_at desc
    limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by lm.created_at desc nulls last, me.room_id;
$$;
