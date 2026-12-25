-- Keep the profile's email copy in step with a confirmed email change.
create function public.sync_display_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set display_email = new.email where id = new.id;
  return new;
end $$;
create trigger trg_sync_display_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_display_email();

-- Callable only with the service role, after the API has checked the password.
create function public.set_phone_number(p_user_id uuid, p_phone text) returns void
language sql security definer set search_path = private as $$
  update private.user_security set phone_number = p_phone where user_id = p_user_id;
$$;
revoke all on function public.set_phone_number(uuid, text) from public, anon, authenticated;
grant execute on function public.set_phone_number(uuid, text) to service_role;

-- Accounts with 2FA can only reach messages from a session that passed it.
create function public.mfa_satisfied() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_satisfied() from public, anon;
grant execute on function public.mfa_satisfied() to authenticated;
create policy messages_require_mfa on public.messages as restrictive for all to authenticated
  using (public.mfa_satisfied()) with check (public.mfa_satisfied());
