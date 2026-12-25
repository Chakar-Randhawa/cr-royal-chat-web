-- Profile privacy: column-level reads, get_my_profile(), and server-enforced presence visibility.
\set ON_ERROR_STOP on

-- Fixtures create their own profiles.
alter table auth.users disable trigger trg_handle_new_user;
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice@secret.example'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob@secret.example');
insert into public.profiles (id, username, display_email, bio, ai_business_mode_enabled, ai_business_context) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice', 'alice@secret.example', 'hi, I am alice', true,  'alice private AI notes'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob',   'bob@secret.example',   'bob here',        false, 'bob private AI notes');

set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';

-- ---------------- harvesting other people's data is refused ----------------
create or replace function pg_temp.denied(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end $$;

do $$
begin
  assert pg_temp.denied('select display_email from public.profiles'), 'display_email must not be readable';
  assert pg_temp.denied('select ai_business_context from public.profiles'), 'ai_business_context must not be readable';
  assert pg_temp.denied('select ai_business_mode_enabled from public.profiles'), 'ai_business_mode_enabled must not be readable';
  assert pg_temp.denied('select show_presence from public.profiles'), 'show_presence must not be readable by others';
  assert pg_temp.denied('select * from public.profiles'), 'select * must be refused (it includes restricted columns)';
  assert pg_temp.denied($q$select display_email from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$),
    'filtering to one person must not help either';
  -- ...also not through a WHERE clause or ORDER BY that touches the column:
  assert pg_temp.denied($q$select id from public.profiles where display_email like '%secret%'$q$), 'probing display_email in WHERE';
  assert pg_temp.denied($q$select id from public.profiles order by display_email$q$), 'probing display_email in ORDER BY';
end $$;

-- ---------------- what other people legitimately see still works ----------------
do $$
declare r record;
begin
  select id, username, avatar_color, bio, status, last_seen_at, theme, onboarding_completed_at, avatar_url
    into r from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  assert r.username = 'bob' and r.bio = 'bob here', 'public columns must stay readable';
end $$;

-- ---------------- own profile, sensitive fields included ----------------
do $$
declare r record;
begin
  select * into r from public.get_my_profile();
  assert r.username = 'alice', 'get_my_profile must return the caller';
  assert r.display_email = 'alice@secret.example' and r.ai_business_context = 'alice private AI notes'
     and r.ai_business_mode_enabled and r.show_presence, 'own sensitive fields must be returned';
  assert (select count(*) from public.get_my_profile()) = 1, 'exactly one row';
end $$;

-- a different caller gets THEIR row, never someone else's
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
do $$
begin
  assert (select display_email from public.get_my_profile()) = 'bob@secret.example', 'bob must get bob';
end $$;

-- ---------------- profile writes still work ----------------
do $$
begin
  perform public.update_profile_settings('new bio', '#10B981', 'cyberpunk');
  assert (select bio from public.get_my_profile()) = 'new bio', 'update_profile_settings must still work';
  update public.profiles set ai_business_context = 'updated notes' where id = auth.uid();
  assert (select ai_business_context from public.get_my_profile()) = 'updated notes', 'own AI notes must stay writable';
end $$;

-- ---------------- presence ----------------
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
declare r record;
begin
  perform public.update_presence_status('online');
  select status, last_seen_at into r from public.profiles where id = auth.uid();
  assert r.status = 'online' and r.last_seen_at is not null, 'visible users publish presence normally';

  -- the client can no longer bypass the RPC
  assert pg_temp.denied($q$update public.profiles set status = 'online' where id = auth.uid()$q$), 'direct status write must be refused';
  assert pg_temp.denied($q$update public.profiles set last_seen_at = now() where id = auth.uid()$q$), 'direct last_seen write must be refused';

  -- hiding wipes what was visible, immediately
  perform public.set_presence_visibility(false);
  select status, last_seen_at into r from public.profiles where id = auth.uid();
  assert r.status = 'offline' and r.last_seen_at is null, 'hiding must clear status and last seen at once';
  assert not (select show_presence from public.get_my_profile()), 'flag must be stored';

  -- while hidden, whatever the client reports, the server stores "offline"
  perform public.update_presence_status('online');
  perform public.update_presence_status('away');
  select status, last_seen_at into r from public.profiles where id = auth.uid();
  assert r.status = 'offline' and r.last_seen_at is null, 'a hidden user must stay offline with no last seen';

  -- and the OTHER user sees exactly that
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', true);
  select status, last_seen_at into r from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  assert r.status = 'offline' and r.last_seen_at is null, 'others must see neither online nor last seen';
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', true);

  -- showing again resumes normal tracking
  perform public.set_presence_visibility(true);
  perform public.update_presence_status('online');
  select status, last_seen_at into r from public.profiles where id = auth.uid();
  assert r.status = 'online' and r.last_seen_at is not null, 'presence must resume once visible again';
end $$;

do $$
begin
  perform public.update_presence_status('invisible');
  raise exception 'invalid status accepted';
exception when others then assert sqlerrm = 'invalid_status', format('got: %s', sqlerrm); end $$;
do $$
begin
  perform public.set_presence_visibility(null);
  raise exception 'null visibility accepted';
exception when others then assert sqlerrm = 'invalid_visibility', format('got: %s', sqlerrm); end $$;

-- ---------------- anonymous callers get nothing ----------------
reset role;
set role anon;
do $$
begin
  assert pg_temp.denied('select username from public.profiles'), 'anon must not read profiles';
  assert pg_temp.denied('select * from public.get_my_profile()'), 'anon must not call get_my_profile';
  assert pg_temp.denied($q$select public.set_presence_visibility(false)$q$), 'anon must not call set_presence_visibility';
  assert pg_temp.denied($q$select public.update_presence_status('online')$q$), 'anon must not call update_presence_status';
end $$;
reset role;

-- the room list (SECURITY INVOKER) must keep working under the new grants
insert into public.rooms (id) values ('11111111-0000-0000-0000-000000000001');
insert into public.room_participants (room_id, user_id) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
begin
  assert (select count(*) from public.get_my_room_list()) = 1, 'the room list must still work';
end $$;
