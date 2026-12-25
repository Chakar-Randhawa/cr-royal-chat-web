-- edit_message(), delete_message(), quoted replies and insert-time forgery protection.
\set ON_ERROR_STOP on

-- Fixtures create their own profiles.
alter table auth.users disable trigger trg_handle_new_user;
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@x.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@x.com');
insert into public.profiles (id, username, display_email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice', 'a@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob',   'b@x.com'),
  ('cccccccc-0000-0000-0000-000000000003', 'carol', 'c@x.com');
insert into public.rooms (id) values
  ('11111111-0000-0000-0000-000000000001'),   -- alice + bob
  ('22222222-0000-0000-0000-000000000002'),   -- alice + carol
  ('33333333-0000-0000-0000-000000000003');   -- bob + carol
insert into public.room_participants (room_id, user_id) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('22222222-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003'),
  ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('33333333-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000003');

-- Fixed ids so assertions read clearly. m1: alice text · m2: bob text · m3: alice encrypted
-- m4: alice photo w/ caption (url shared with m5) · m5: forwarded copy of m4 · m6: alice voice (unique url)
-- m7: alice forwarded · m8: alice AI · m9: alice text, old · m10: carol text in the alice/carol room
insert into public.messages (id, room_id, sender_id, content, is_encrypted, iv, media_meta, is_forwarded, is_ai_generated, created_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'hello', false, null, null, false, false, now()),
  ('a0000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'from bob', false, null, null, false, false, now()),
  ('a0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Y2lwaGVy', true, 'aXY=', null, false, false, now()),
  ('a0000000-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'a caption', false, null, '{"url":"https://x/storage/v1/object/public/chat-attachments/u/photo.png","type":"image/png","size":10}', false, false, now()),
  ('a0000000-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'a caption', false, null, '{"url":"https://x/storage/v1/object/public/chat-attachments/u/photo.png","type":"image/png","size":10}', true, false, now()),
  ('a0000000-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '', false, null, '{"url":"https://x/storage/v1/object/public/chat-attachments/u/voice.webm","type":"audio/webm","size":5}', false, false, now()),
  ('a0000000-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'fwd', false, null, null, true, false, now()),
  ('a0000000-0000-0000-0000-000000000008', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'ai says', false, null, null, false, true, now()),
  ('a0000000-0000-0000-0000-000000000009', '11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'old text', false, null, null, false, false, now() - interval '16 minutes'),
  ('a0000000-0000-0000-0000-000000000010', '22222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 'carol here', false, null, null, false, false, now());
insert into public.message_reactions (message_id, room_id, user_id, emoji) values
  ('a0000000-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', '👍');

-- ============================ ALICE ============================
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

-- ---- edit: happy path -------------------------------------------------
do $$
declare r public.messages;
begin
  r := public.edit_message('a0000000-0000-0000-0000-000000000001', '  hello again  ');
  assert r.content = 'hello again', format('content not trimmed/updated: [%s]', r.content);
  assert r.edited_at is not null, 'edited_at must be set';
  assert r.created_at = (select created_at from public.messages where id = r.id), 'created_at must not change';
end $$;

-- ---- edit: rejections (each must raise exactly this error) ------------
do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000002', 'hijack');
  raise exception 'bob''s message was editable by alice';
exception when others then assert sqlerrm = 'message_not_found', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000010', 'x');
  raise exception 'edit succeeded on a message in someone else''s room';
exception when others then assert sqlerrm = 'message_not_found', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('99999999-0000-0000-0000-000000000000', 'x');
  raise exception 'edit succeeded on a nonexistent id';
exception when others then assert sqlerrm = 'message_not_found', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000009', 'too late');
  raise exception 'edit succeeded after the window';
exception when others then assert sqlerrm = 'edit_window_expired', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000007', 'x');
  raise exception 'forwarded message was editable';
exception when others then assert sqlerrm = 'not_editable', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000008', 'x');
  raise exception 'AI message was editable';
exception when others then assert sqlerrm = 'not_editable', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000001', '   ');
  raise exception 'text message became empty';
exception when others then assert sqlerrm = 'empty_content', format('got: %s', sqlerrm); end $$;

-- ---- edit: media caption may be cleared; voice note (no caption) too ---
do $$
declare r public.messages;
begin
  r := public.edit_message('a0000000-0000-0000-0000-000000000004', '');
  assert r.content = '' and r.media_meta is not null, 'caption removal must keep the media';
end $$;

-- ---- edit: encryption mode is fixed -----------------------------------
do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000003', 'plaintext into encrypted');
  raise exception 'encrypted message accepted an edit without a new IV';
exception when others then assert sqlerrm = 'invalid_encrypted_edit', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000001', 'x', 'c29tZWl2');
  raise exception 'plain message accepted an IV';
exception when others then assert sqlerrm = 'invalid_encrypted_edit', format('got: %s', sqlerrm); end $$;

do $$
declare r public.messages;
begin
  r := public.edit_message('a0000000-0000-0000-0000-000000000003', 'bmV3Y2lwaGVy', 'bmV3aXY=');
  assert r.content = 'bmV3Y2lwaGVy' and r.iv = 'bmV3aXY=', 'ciphertext and IV must both be replaced, untouched';
  assert r.is_encrypted, 'must stay encrypted';
end $$;

-- ---- clients still cannot touch messages directly ----------------------
do $$
declare n int;
begin
  update public.messages set content = 'sneaky' where id = 'a0000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'a direct UPDATE must affect no rows';
  delete from public.messages where id = 'a0000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'a direct DELETE must affect no rows';
end $$;

-- ---- quoted replies ----------------------------------------------------
do $$
declare ok_id uuid;
begin
  insert into public.messages (room_id, sender_id, content, reply_to_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'quoting bob',
          'a0000000-0000-0000-0000-000000000002')
  returning id into ok_id;
  assert ok_id is not null, 'a same-room quote must be accepted';
end $$;

do $$ begin
  insert into public.messages (room_id, sender_id, content, reply_to_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'cross-room quote',
          'a0000000-0000-0000-0000-000000000010');
  raise exception 'a quote of a message from another room was accepted';
exception when others then assert sqlerrm = 'invalid_reply_target', format('got: %s', sqlerrm); end $$;

do $$ begin
  insert into public.messages (room_id, sender_id, content, reply_to_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'quote of nothing',
          '99999999-0000-0000-0000-000000000000');
  raise exception 'a quote of a nonexistent message was accepted';
exception when others then assert sqlerrm = 'invalid_reply_target', format('got: %s', sqlerrm); end $$;

do $$ begin
  insert into public.messages (room_id, sender_id, content, parent_id, reply_to_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'quote inside a thread',
          'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002');
  raise exception 'a thread reply was allowed to carry a quote';
exception when others then assert sqlerrm = 'invalid_reply_target', format('got: %s', sqlerrm); end $$;

-- ---- a client cannot forge "edited"/"deleted" at insert ----------------
do $$
declare r public.messages;
begin
  insert into public.messages (room_id, sender_id, content, edited_at, deleted_at)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'forged', now(), now())
  returning * into r;
  assert r.edited_at is null and r.deleted_at is null, 'forged edited_at/deleted_at must be discarded';
end $$;

-- ---- regression: poll messages (empty text, poll link) must be insertable ----
reset role;
insert into public.polls (id, room_id, created_by, question, options)
values ('b0000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001',
        'aaaaaaaa-0000-0000-0000-000000000001', 'Lunch?', '["a","b"]'::jsonb);
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
declare r public.messages;
begin
  insert into public.messages (room_id, sender_id, content, poll_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '',
          'b0000000-0000-0000-0000-000000000001')
  returning * into r;
  assert r.poll_id is not null, 'a poll message must be insertable';
  begin
    insert into public.messages (room_id, sender_id, content)
    values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '   ');
    raise exception 'a completely empty message was accepted';
  exception when check_violation then null; end;
end $$;

do $$ begin
  perform public.edit_message('a0000000-0000-0000-0000-000000000001', repeat('x', 4001));
  raise exception 'over-long edit accepted';
exception when others then assert sqlerrm = 'content_too_long', format('got: %s', sqlerrm); end $$;

-- ---- delete -------------------------------------------------------------
-- m6 (voice): unique file => the file URL comes back so the caller can remove it
do $$
declare url text; r public.messages;
begin
  url := public.delete_message('a0000000-0000-0000-0000-000000000006');
  assert url = 'https://x/storage/v1/object/public/chat-attachments/u/voice.webm', format('orphaned url wrong: %s', url);
  select * into r from public.messages where id = 'a0000000-0000-0000-0000-000000000006';
  assert r.deleted_at is not null and r.content = '' and r.media_meta is null and r.poll_id is null and r.iv is null, 'tombstone must be wiped';
  assert not exists (select 1 from public.message_reactions where message_id = r.id), 'reactions must go with the message';
end $$;

-- m4 (photo) shares its file with m5 (forwarded copy): the file must be kept
do $$
declare url text;
begin
  url := public.delete_message('a0000000-0000-0000-0000-000000000004');
  assert url is null, 'a file still used by another message must not be reported for removal';
end $$;

do $$ begin
  assert public.delete_message('a0000000-0000-0000-0000-000000000006') is null, 'second delete must be a quiet no-op';
end $$;

-- an encrypted message can be deleted too (tombstone must satisfy encrypted_requires_iv)
do $$
declare r public.messages;
begin
  perform public.delete_message('a0000000-0000-0000-0000-000000000003');
  select * into r from public.messages where id = 'a0000000-0000-0000-0000-000000000003';
  assert r.deleted_at is not null and r.content = '' and r.iv is null and r.is_encrypted = false, 'encrypted tombstone must be cleared';
end $$;

-- a poll message can be deleted; the poll link is dropped
do $$
declare r public.messages;
begin
  perform public.delete_message((select id from public.messages where poll_id = 'b0000000-0000-0000-0000-000000000001'));
  select * into r from public.messages where content = '' and poll_id is null and deleted_at is not null and id <> 'a0000000-0000-0000-0000-000000000006' and id <> 'a0000000-0000-0000-0000-000000000003' limit 1;
  assert found, 'poll message tombstone missing';
end $$;

do $$ begin perform public.delete_message('a0000000-0000-0000-0000-000000000002');
  raise exception 'alice deleted bob''s message';
exception when others then assert sqlerrm = 'message_not_found', format('got: %s', sqlerrm); end $$;

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000006', 'zombie');
  raise exception 'a deleted message was editable';
exception when others then assert sqlerrm = 'message_deleted', format('got: %s', sqlerrm); end $$;

do $$ begin
  insert into public.messages (room_id, sender_id, content, reply_to_id)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'quote of a deleted msg',
          'a0000000-0000-0000-0000-000000000006');
  raise exception 'a deleted message could be quoted';
exception when others then assert sqlerrm = 'invalid_reply_target', format('got: %s', sqlerrm); end $$;

-- ---- room list: a deleted newest message is flagged, not previewed ------
do $$
declare r record;
begin
  insert into public.messages (id, room_id, sender_id, content, created_at)
  values ('a0000000-0000-0000-0000-000000000099', '22222222-0000-0000-0000-000000000002',
          'aaaaaaaa-0000-0000-0000-000000000001', 'about to vanish', now() + interval '1 minute');
  perform public.delete_message('a0000000-0000-0000-0000-000000000099');
  select * into r from public.get_my_room_list() where other_username = 'carol';
  assert r.last_is_deleted is true, 'room list must flag a deleted newest message';
  assert r.last_content = '', 'deleted content must not appear in the preview';
end $$;

-- ---- rate limit: the 21st edit inside a minute is refused ---------------
do $$
declare i int;
begin
  for i in 1..25 loop
    begin
      perform public.edit_message('a0000000-0000-0000-0000-000000000001', 'edit ' || i);
    exception when others then
      assert sqlerrm like 'rate_limited%', format('unexpected error on edit %s: %s', i, sqlerrm);
      assert i > 1, 'rate limit tripped far too early';
      return;
    end;
  end loop;
  raise exception 'no rate limit after 25 rapid edits';
end $$;

-- ============================ BLOCKED =============================
reset role;
delete from private.rate_limit_events where bucket = 'message_edit';
insert into public.blocked_users (blocker_id, blocked_id)
values ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000001', 'edit while blocked');
  raise exception 'a blocked user received an edit';
exception when others then assert sqlerrm = 'blocked', format('got: %s', sqlerrm); end $$;

-- retracting is still allowed while blocked
do $$ begin perform public.delete_message('a0000000-0000-0000-0000-000000000001'); end $$;

-- ============================== ANON ==============================
reset role;
set role anon;
do $$ begin perform public.edit_message('a0000000-0000-0000-0000-000000000001', 'x');
  raise exception 'anon could call edit_message';
exception when insufficient_privilege then null; end $$;
do $$ begin perform public.delete_message('a0000000-0000-0000-0000-000000000001');
  raise exception 'anon could call delete_message';
exception when insufficient_privilege then null; end $$;
reset role;
