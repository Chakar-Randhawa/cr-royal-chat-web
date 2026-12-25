-- =====================================================================
-- CR Royal Chat — Phase 11d Migration: stickers and GIFs
-- =====================================================================
-- Stickers and GIFs are ordinary media messages whose media_meta carries
-- an extra `kind` ('sticker' | 'gif'). What makes them different is where
-- the picture may come from, and that is now enforced by the database:
--
--   sticker  → a file shipped with the app:   /stickers/<id>.svg
--   gif      → the GIF provider's CDN (GIPHY): https://media*.giphy.com/…
--   (none)   → our own attachments bucket:     …/storage/v1/object/public/chat-attachments/…
--
-- Without this, `media_meta.url` was any string a client cared to send,
-- and the recipient's browser would fetch it: an easy way to learn a
-- contact's IP address or track when they open a chat. (The CSP's
-- img-src already stops most hosts from loading, but a database rule
-- does not depend on the browser.) A "sticker" can no longer be an
-- arbitrary image, and a GIF can only point at the provider's CDN.
--
-- The URL rule is added NOT VALID: new and updated rows are checked,
-- rows that already exist are left alone rather than risk failing the
-- migration on historical data.
-- ---------------------------------------------------------------------

alter table public.messages
  add constraint media_meta_kind_valid check (
    media_meta is null
    or (media_meta ->> 'kind') is null
    or (media_meta ->> 'kind') in ('sticker', 'gif')
  );

alter table public.messages
  add constraint media_meta_url_allowed check (
    media_meta is null
    or case media_meta ->> 'kind'
         when 'sticker' then media_meta ->> 'url' ~ '^/stickers/[a-z0-9-]{1,40}\.svg$'
         when 'gif'     then media_meta ->> 'url' ~ '^https://(media[0-9]*|i)\.giphy\.com/'
         else                media_meta ->> 'url' ~ '^https?://[^/]+/storage/v1/object/public/chat-attachments/.+'
       end
  ) not valid;

-- ---------------------------------------------------------------------
-- edit_message: a sticker or GIF has no text to edit
-- ---------------------------------------------------------------------
-- Identical to the 0014 version except for the added `kind` condition
-- in the "not_editable" rule (editing would otherwise let someone bolt
-- text onto a sticker).
create or replace function public.edit_message(
  p_message_id uuid,
  p_content text,
  p_iv text default null
)
returns public.messages
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_edit_window constant interval := interval '15 minutes';
  v_content text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_msg
  from public.messages
  where id = p_message_id
  for update;

  if not found
     or v_msg.sender_id <> v_uid
     or not public.is_room_participant(v_msg.room_id)
     or (v_msg.expires_at is not null and v_msg.expires_at <= now()) then
    raise exception 'message_not_found';
  end if;

  if v_msg.deleted_at is not null then
    raise exception 'message_deleted';
  end if;

  if v_msg.poll_id is not null
     or v_msg.is_forwarded
     or v_msg.is_ai_generated
     or (v_msg.media_meta ->> 'kind') is not null then
    raise exception 'not_editable';
  end if;

  if now() - v_msg.created_at > v_edit_window then
    raise exception 'edit_window_expired';
  end if;

  if exists (
    select 1
    from public.room_participants rp
    where rp.room_id = v_msg.room_id
      and rp.user_id <> v_uid
      and public.is_blocked_pair(v_uid, rp.user_id)
  ) then
    raise exception 'blocked';
  end if;

  if not private.check_rate_limit('message_edit', v_uid::text, 20, interval '1 minute') then
    raise exception 'rate_limited: editing too fast, please slow down';
  end if;

  if v_msg.is_encrypted then
    if p_iv is null or btrim(p_iv) = '' or p_content is null or btrim(p_content) = '' then
      raise exception 'invalid_encrypted_edit';
    end if;
    v_content := p_content;
  else
    if p_iv is not null then
      raise exception 'invalid_encrypted_edit';
    end if;
    v_content := btrim(coalesce(p_content, ''));
    if v_content = '' and v_msg.media_meta is null then
      raise exception 'empty_content';
    end if;
  end if;

  if char_length(v_content) > 4000 then
    raise exception 'content_too_long';
  end if;

  update public.messages
  set content = v_content,
      iv = case when is_encrypted then p_iv else iv end,
      edited_at = now()
  where id = p_message_id
  returning * into v_msg;

  return v_msg;
end;
$$;

revoke all on function public.edit_message(uuid, text, text) from public, anon;
grant execute on function public.edit_message(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Room list: say "Sticker" / "GIF" instead of a generic attachment
-- ---------------------------------------------------------------------
drop function if exists public.get_my_room_list();

create function public.get_my_room_list()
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
    order by m.created_at desc
    limit 1
  ) lm on true
  where me.user_id = auth.uid()
  order by lm.created_at desc nulls last, me.room_id;
$$;

revoke all on function public.get_my_room_list() from public, anon;
grant execute on function public.get_my_room_list() to authenticated;
