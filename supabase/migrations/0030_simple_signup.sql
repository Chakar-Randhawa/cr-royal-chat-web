-- Sign up is email + password + username, or Google. No phone or birth date.
alter table private.user_security
  alter column phone_number drop not null,
  alter column date_of_birth drop not null;

-- Every new account gets its profile, however it signed up. Without a usable
-- username it gets a "pending_" one and picks its own on /welcome.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  v_name text := new.raw_user_meta_data ->> 'username';
  v_ok boolean;
begin
  v_ok := coalesce(v_name ~ '^[a-zA-Z0-9_]{3,20}$' and lower(v_name) not like 'pending\_%'
    and not exists (select 1 from public.profiles where username = v_name::citext), false);
  insert into private.user_security (user_id) values (new.id) on conflict do nothing;
  insert into public.profiles (id, username, display_email, onboarding_step, onboarding_completed_at)
  values (new.id,
    case when v_ok then v_name else 'pending_' || substr(replace(new.id::text, '-', ''), 1, 12) end,
    new.email, case when v_ok then 4 else 1 end, case when v_ok then now() end)
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger trg_handle_new_user after insert on auth.users
  for each row execute function public.handle_new_user();
