-- =====================================================================
-- CR Royal Chat — Phase 11b Migration: room list RPC
-- =====================================================================
-- The chat list used to be built in a Server Component by downloading
-- EVERY message of EVERY room just to pick the newest one per room,
-- and it was only computed on a full page load. The new app shell keeps
-- the list mounted and refreshes it live, so it needs a query that is
-- cheap to repeat: one row per room, with only the newest message
-- joined in via a LATERAL subquery (served by the existing
-- idx_messages_room_created index — one index probe per room).
--
-- SECURITY INVOKER on purpose: every table touched here is read under
-- the caller's own RLS, so the caller only ever sees rooms they belong
-- to and messages that are not expired (messages_select_participant_
-- not_expired). The function adds no access of its own.
-- ---------------------------------------------------------------------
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
  last_is_encrypted boolean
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
    coalesce(lm.is_encrypted, false)
  from public.room_participants me
  join public.room_participants other
    on other.room_id = me.room_id
   and other.user_id <> me.user_id
  join public.profiles p
    on p.id = other.user_id
  left join lateral (
    select m.content, m.created_at, m.sender_id, m.read_status, m.media_meta, m.is_encrypted
    from public.messages m
    where m.room_id = me.room_id
    order by m.created_at desc
    limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by lm.created_at desc nulls last, me.room_id;
$$;

revoke all on function public.get_my_room_list() from public, anon;
grant execute on function public.get_my_room_list() to authenticated;
