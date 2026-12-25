-- get_my_room_list(): correct rows, newest VISIBLE message, RLS isolation, no anon access.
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
  ('11111111-0000-0000-0000-000000000001'),   -- alice + bob, has messages
  ('22222222-0000-0000-0000-000000000002'),   -- alice + carol, empty
  ('33333333-0000-0000-0000-000000000003');   -- bob + carol: alice must never see it
insert into public.room_participants (room_id, user_id) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('22222222-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003'),
  ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('33333333-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000003');
insert into public.messages (room_id, sender_id, content, created_at) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'old one',        now() - interval '2 hours'),
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'newest visible',  now() - interval '1 hour'),
  ('33333333-0000-0000-0000-000000000003', 'bbbbbbbb-0000-0000-0000-000000000002', 'secret b-c',      now());
-- Newer than "newest visible" but already expired: RLS must hide it.
insert into public.messages (room_id, sender_id, content, created_at, expires_at) values
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'expired', now() - interval '10 minutes', now() - interval '1 minute');

set role authenticated;

set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
declare r record; n int; first_user text; second_user text;
begin
  select count(*) into n from public.get_my_room_list();
  assert n = 2, format('alice should see 2 rooms, saw %s', n);

  select other_username, last_content into r from public.get_my_room_list() offset 0 limit 1;
  assert r.other_username = 'bob', 'rooms with messages must come first';
  assert r.last_content = 'newest visible', format('expired message leaked: %s', r.last_content);

  select other_username, last_created_at into r from public.get_my_room_list() offset 1 limit 1;
  assert r.other_username = 'carol' and r.last_created_at is null, 'empty room must be listed last with no message';

  assert not exists (select 1 from public.get_my_room_list() where room_id = '33333333-0000-0000-0000-000000000003'),
    'alice must not see the bob/carol room';
end $$;

set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
do $$
declare n int; preview text;
begin
  select count(*) into n from public.get_my_room_list();
  assert n = 2, format('carol should see 2 rooms, saw %s', n);
  select last_content into preview from public.get_my_room_list() where other_username = 'bob';
  assert preview = 'secret b-c', 'carol must see her own conversation preview';
end $$;

reset role;
set role anon;
do $$
begin
  perform * from public.get_my_room_list();
  raise exception 'anon must not be able to execute get_my_room_list()';
exception when insufficient_privilege then
  null;  -- expected
end $$;
reset role;
