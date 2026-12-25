-- Behaviour of migrations 0017-0028. Each block raises on failure.
\set ON_ERROR_STOP on
-- Fixtures create their own profiles.
alter table auth.users disable trigger trg_handle_new_user;
insert into auth.users (id, email) values
 ('aaaaaaaa-0000-0000-0000-000000000001','a@x.com'), ('bbbbbbbb-0000-0000-0000-000000000002','b@x.com');
insert into public.profiles (id, username, display_email) values
 ('aaaaaaaa-0000-0000-0000-000000000001','alice','a@x.com'), ('bbbbbbbb-0000-0000-0000-000000000002','bob','b@x.com');
insert into public.rooms (id) values ('11111111-0000-0000-0000-000000000001');
insert into public.room_participants (room_id, user_id) select '11111111-0000-0000-0000-000000000001', id from public.profiles;
insert into public.messages (id, room_id, sender_id, content) values
 ('22222222-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','hello');

-- The pre-request hook must not break anonymous requests.
set role anon;
select public.require_mfa();
reset role;

set role authenticated;
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
select public.require_mfa();
update public.profiles set read_receipts_enabled = false, display_name = 'Bobby' where id = auth.uid();
insert into public.hidden_messages (message_id) values ('22222222-0000-0000-0000-000000000001');
do $$ begin
  assert (select last_content from public.get_my_room_list()) is null, 'hidden message still in preview';
end $$;
select public.update_message_status('11111111-0000-0000-0000-000000000001', 'read');
do $$ begin
  assert (select receipt_hidden and read_status = 'read' from public.messages where id = '22222222-0000-0000-0000-000000000001'), 'receipt flag';
end $$;
insert into public.call_history (id, room_id, media_type) values (gen_random_uuid(), '11111111-0000-0000-0000-000000000001', 'audio');
insert into public.reports (reported_id, reason) values ('aaaaaaaa-0000-0000-0000-000000000001', 'spam spam');
do $$ begin
  assert (select count(*) from public.reports) = 0, 'non-moderator can read reports';
  assert not public.is_moderator(), 'unexpected moderator';
end $$;
do $$ declare g uuid; begin
  g := public.create_group('Team');
  perform public.add_group_member(g, 'alice');
  insert into public.group_messages (group_id, content) values (g, 'hi');
  assert public.can_use_group_call('groupcall:' || g), 'member refused group call';
  assert not public.can_use_group_call('groupcall:nonsense'), 'bad topic accepted';
end $$;
reset role;

-- With a verified factor, an aal1 session is locked out.
insert into auth.mfa_factors (user_id, status) values ('bbbbbbbb-0000-0000-0000-000000000002','verified');
set role authenticated;
do $$ begin
  assert (select count(*) from public.messages) = 0, 'aal1 read messages';
  assert (select count(*) from public.profiles) = 0, 'aal1 read profiles';
  begin
    perform public.require_mfa();
    raise exception 'hook let aal1 through';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"aal":"aal2"}';
do $$ begin assert (select count(*) from public.messages) = 1, 'aal2 refused'; end $$;
