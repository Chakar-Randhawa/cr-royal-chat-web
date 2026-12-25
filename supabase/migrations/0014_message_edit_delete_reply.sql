-- =====================================================================
-- CR Royal Chat — Phase 11c Migration: quoted replies, edit, delete
-- =====================================================================
-- Messages stay immutable to clients (messages_no_client_update /
-- messages_no_client_delete are untouched). The only ways to change a
-- sent message are the two SECURITY DEFINER functions below, which
-- enforce the rules in one place:
--
--   edit_message()    sender only · text content only · 15-minute window ·
--                     not forwarded / AI-generated / poll · blocked pairs
--                     cannot receive edits · rate limited
--   delete_message()  sender only · "delete for everyone": the row stays as
--                     a tombstone (so threads, quotes and read state keep
--                     working) but its content, media and poll link are wiped
--
-- Quoted replies (reply_to_id) are a different thing from threads
-- (parent_id): a quote lives in the main timeline and only *points at*
-- an earlier message. There is deliberately no foreign key — if the
-- quoted message is later removed (self-destruct sweep) the quote simply
-- reads "original message unavailable" instead of being rewritten.
-- ---------------------------------------------------------------------

alter table public.messages
  add column reply_to_id uuid,
  add column edited_at timestamptz,
  add column deleted_at timestamptz;

create index idx_messages_reply_to
  on public.messages (reply_to_id)
  where reply_to_id is not null;

-- A message must carry text, media, a poll, or be a deletion tombstone.
-- The previous rule (text or media) rejected every poll message — a poll
-- message has no text of its own — so creating a poll failed at the
-- message insert. Tombstones are empty by definition.
alter table public.messages
  drop constraint content_or_media_present;

alter table public.messages
  add constraint content_or_media_present check (
    length(btrim(content)) > 0
    or media_meta is not null
    or poll_id is not null
    or deleted_at is not null
  );

-- ---------------------------------------------------------------------
-- Insert-time validation
-- ---------------------------------------------------------------------
-- edited_at / deleted_at may only ever be written by the functions
-- below; without this a client could insert a message that already
-- claims to be edited or deleted. A quote must point at a live,
-- top-level message of the SAME room — otherwise it could be used to
-- reference (and probe the existence of) messages elsewhere.
create or replace function public.validate_reply_target()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.edited_at := null;
  new.deleted_at := null;

  if new.reply_to_id is not null then
    if new.parent_id is not null then
      raise exception 'invalid_reply_target';
    end if;

    if not exists (
      select 1
      from public.messages m
      where m.id = new.reply_to_id
        and m.room_id = new.room_id
        and m.parent_id is null
        and m.deleted_at is null
        and (m.expires_at is null or m.expires_at > now())
    ) then
      raise exception 'invalid_reply_target';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_validate_reply_target
  before insert on public.messages
  for each row
  execute function public.validate_reply_target();

-- ---------------------------------------------------------------------
-- edit_message
-- ---------------------------------------------------------------------
-- p_content is plaintext for ordinary messages, or the NEW base64
-- ciphertext for a Secret Chat message (with its new p_iv — a reused IV
-- under AES-GCM would be a real cryptographic failure, so the client
-- must encrypt the edit afresh). The server never sees Secret Chat
-- plaintext; it can only check that the encryption mode is unchanged.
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

  -- One error for "no such message", "not yours" and "not in your room"
  -- so the function cannot be used to probe for message ids.
  if not found
     or v_msg.sender_id <> v_uid
     or not public.is_room_participant(v_msg.room_id)
     or (v_msg.expires_at is not null and v_msg.expires_at <= now()) then
    raise exception 'message_not_found';
  end if;

  if v_msg.deleted_at is not null then
    raise exception 'message_deleted';
  end if;

  if v_msg.poll_id is not null or v_msg.is_forwarded or v_msg.is_ai_generated then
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
    -- A caption may be removed from a media message, but a text
    -- message cannot become empty (delete it instead).
    if v_content = '' and v_msg.media_meta is null then
      raise exception 'empty_content';
    end if;
  end if;

  -- Same ceiling as the content_max_length table constraint, but with a clean error.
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
-- delete_message  ("delete for everyone")
-- ---------------------------------------------------------------------
-- Returns the public URL of the attachment IF this message was the last
-- one referencing it, so the caller (which owns the storage object) can
-- remove the file: the chat-attachments bucket is public, so without
-- that a "deleted" photo would stay reachable by anyone holding the
-- link. A forwarded copy points at the same file — in that case the
-- file must stay, and NULL is returned.
-- Idempotent: deleting an already-deleted message succeeds with NULL.
create or replace function public.delete_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_media_url text;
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
     or not public.is_room_participant(v_msg.room_id) then
    raise exception 'message_not_found';
  end if;

  if v_msg.deleted_at is not null then
    return null;
  end if;

  v_media_url := v_msg.media_meta ->> 'url';

  -- is_encrypted is cleared as well: a tombstone holds no ciphertext, and
  -- encrypted_requires_iv would otherwise forbid wiping the IV.
  update public.messages
  set content = '',
      is_encrypted = false,
      iv = null,
      media_meta = null,
      poll_id = null,
      deleted_at = now()
  where id = p_message_id;

  delete from public.message_reactions where message_id = p_message_id;

  if v_media_url is not null
     and not exists (
       select 1
       from public.messages m
       where m.id <> p_message_id
         and m.media_meta ->> 'url' = v_media_url
     ) then
    return v_media_url;
  end if;

  return null;
end;
$$;

revoke all on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Room list: a deleted newest message must not leak a stale preview
-- ---------------------------------------------------------------------
-- The return type gains a column, which CREATE OR REPLACE cannot do.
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
  last_has_poll boolean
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
    coalesce(lm.poll_id is not null, false)
  from public.room_participants me
  join public.room_participants other
    on other.room_id = me.room_id
   and other.user_id <> me.user_id
  join public.profiles p
    on p.id = other.user_id
  left join lateral (
    select m.content, m.created_at, m.sender_id, m.read_status, m.media_meta, m.is_encrypted, m.deleted_at, m.poll_id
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
