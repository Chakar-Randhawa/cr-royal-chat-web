\set ON_ERROR_STOP on
alter table auth.users enable trigger trg_handle_new_user;
insert into auth.users (id, email, raw_user_meta_data) values
 ('cccccccc-0000-0000-0000-000000000001','c@x.com','{"username":"carol_1"}'),
 ('dddddddd-0000-0000-0000-000000000001','d@x.com','{"username":"CAROL_1"}'),
 ('eeeeeeee-0000-0000-0000-000000000001','e@x.com', null);
do $$ begin
  assert (select username = 'carol_1' and onboarding_step = 4 from public.profiles where id = 'cccccccc-0000-0000-0000-000000000001'), 'username not used';
  assert (select count(*) = 2 from public.profiles where username like 'pending\_%' and id::text ~ '^(dddd|eeee)'), 'fallback missing';
end $$;
