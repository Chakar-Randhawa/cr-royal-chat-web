-- Stickers and GIFs: where their media_meta.url may point, and what can be done to them.
\set ON_ERROR_STOP on

-- Fixtures create their own profiles.
alter table auth.users disable trigger trg_handle_new_user;
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@x.com');
insert into public.profiles (id, username, display_email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice', 'a@x.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob',   'b@x.com');
insert into public.rooms (id) values ('11111111-0000-0000-0000-000000000001');
insert into public.room_participants (room_id, user_id) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');

-- By design the URL rule is NOT VALID: it guards new/updated rows without risking the migration on old data.
do $$ begin
  assert not (select convalidated from pg_constraint where conname = 'media_meta_url_allowed'),
    'media_meta_url_allowed is expected to be NOT VALID';
  assert (select count(*) from pg_constraint where conname = 'media_meta_url_allowed') = 1;
end $$;

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

-- helper: try to insert a message with this media_meta; return the SQLSTATE class ('ok' on success)
create or replace function pg_temp.try_media(p_meta jsonb) returns text language plpgsql as $$
begin
  insert into public.messages (room_id, sender_id, content, media_meta)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '', p_meta);
  return 'ok';
exception when check_violation then
  return 'rejected';
end $$;

-- ---------------- stickers ----------------
do $$
declare ok_meta jsonb := '{"url":"/stickers/happy-face.svg","type":"image/svg+xml","size":0,"kind":"sticker"}';
begin
  assert pg_temp.try_media(ok_meta) = 'ok', 'a valid sticker must be accepted';

  assert pg_temp.try_media(ok_meta || '{"url":"https://evil.example/pixel.svg"}') = 'rejected', 'sticker with an external url';
  assert pg_temp.try_media(ok_meta || '{"url":"https://x.supabase.co/storage/v1/object/public/chat-attachments/u/a.svg"}') = 'rejected', 'sticker pointing at an uploaded file';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/../etc.svg"}') = 'rejected', 'sticker path traversal';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/UPPER.svg"}') = 'rejected', 'sticker id must be lower-case';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/a.png"}') = 'rejected', 'sticker must be an .svg';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/a/b.svg"}') = 'rejected', 'sticker in a sub-folder';
  assert pg_temp.try_media(ok_meta || ('{"url":"/stickers/' || repeat('a', 41) || '.svg"}')::jsonb) = 'rejected', 'sticker id too long';
  assert pg_temp.try_media(ok_meta || '{"url":"//evil.example/stickers/a.svg"}') = 'rejected', 'protocol-relative url';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/a.svg.png"}') = 'rejected', 'trailing junk after .svg';
  assert pg_temp.try_media(ok_meta || '{"url":"/stickers/a.svg?x=https://evil.example"}') = 'rejected', 'query string on a sticker';
end $$;

-- ---------------- GIFs ----------------
do $$
declare gif jsonb := '{"url":"https://media3.giphy.com/media/abc/200.gif","type":"image/gif","size":1234,"kind":"gif"}';
begin
  assert pg_temp.try_media(gif) = 'ok', 'a GIPHY gif must be accepted';
  assert pg_temp.try_media(gif || '{"url":"https://media.giphy.com/media/abc/200.gif"}') = 'ok', 'media.giphy.com';
  assert pg_temp.try_media(gif || '{"url":"https://i.giphy.com/abc.gif"}') = 'ok', 'i.giphy.com';

  assert pg_temp.try_media(gif || '{"url":"http://media.giphy.com/media/abc/200.gif"}') = 'rejected', 'plain http';
  assert pg_temp.try_media(gif || '{"url":"https://evil.example/200.gif"}') = 'rejected', 'foreign host';
  assert pg_temp.try_media(gif || '{"url":"https://media.giphy.com.evil.example/200.gif"}') = 'rejected', 'giphy as a sub-domain prefix of another host';
  assert pg_temp.try_media(gif || '{"url":"https://evilgiphy.com/200.gif"}') = 'rejected', 'look-alike domain';
  assert pg_temp.try_media(gif || '{"url":"https://giphy.com/media/abc/200.gif"}') = 'rejected', 'bare giphy.com is not the CDN';
  assert pg_temp.try_media(gif || '{"url":"https://user@media.giphy.com/x.gif"}') = 'rejected', 'userinfo trick';
  assert pg_temp.try_media(gif || '{"url":"/stickers/a.svg"}') = 'rejected', 'gif cannot claim a sticker path';
end $$;

-- ---------------- ordinary attachments & unknown kinds ----------------
do $$
declare att jsonb := '{"url":"https://x.supabase.co/storage/v1/object/public/chat-attachments/u/photo.png","type":"image/png","size":10}';
begin
  assert pg_temp.try_media(att) = 'ok', 'a normal attachment must still be accepted';
  assert pg_temp.try_media(att || '{"url":"http://127.0.0.1:54321/storage/v1/object/public/chat-attachments/u/p.png"}') = 'ok', 'local-dev storage url';

  assert pg_temp.try_media(att || '{"url":"https://evil.example/pixel.png"}') = 'rejected', 'a tracking pixel as an "attachment"';
  assert pg_temp.try_media(att || '{"url":"https://x.supabase.co/storage/v1/object/public/stories/u/p.png"}') = 'rejected', 'another bucket';
  assert pg_temp.try_media(att || '{"url":"https://x.supabase.co/storage/v1/object/public/chat-attachments/"}') = 'rejected', 'bucket root, no object';
  assert pg_temp.try_media(att || '{"kind":"video"}') = 'rejected', 'unknown kind';
  assert pg_temp.try_media(att || '{"kind":"sticker"}') = 'rejected', 'an upload cannot be relabelled as a sticker';
  assert pg_temp.try_media(att || '{"kind":"gif"}') = 'rejected', 'an upload cannot be relabelled as a gif';
end $$;

-- ---------------- edit / delete / forward / room list ----------------
do $$
declare sticker_id uuid; gif_id uuid; url text; r record;
begin
  insert into public.messages (room_id, sender_id, content, media_meta)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '',
          '{"url":"/stickers/lol.svg","type":"image/svg+xml","size":0,"kind":"sticker"}') returning id into sticker_id;
  insert into public.messages (room_id, sender_id, content, media_meta, created_at)
  values ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '',
          '{"url":"https://media1.giphy.com/media/q/200.gif","type":"image/gif","size":5,"kind":"gif"}', now() + interval '1 second') returning id into gif_id;

  begin
    perform public.edit_message(sticker_id, 'adding text to a sticker');
    raise exception 'a sticker was editable';
  exception when others then assert sqlerrm = 'not_editable', format('got: %s', sqlerrm); end;
  begin
    perform public.edit_message(gif_id, 'adding text to a gif');
    raise exception 'a gif was editable';
  exception when others then assert sqlerrm = 'not_editable', format('got: %s', sqlerrm); end;

  select * into r from public.get_my_room_list() where other_username = 'bob';
  assert r.last_media_kind = 'gif' and r.last_has_media, format('room list kind: %s', r.last_media_kind);

  -- deleting a sticker is allowed; it returns the (non-storage) url, which the client ignores
  url := public.delete_message(gif_id);
  select * into r from public.get_my_room_list() where other_username = 'bob';
  assert r.last_media_kind is null and r.last_is_deleted, 'a deleted gif must not leave its kind behind';
end $$;
