-- =====================================================================
-- CR Royal Chat — Phase 11e Migration: profile privacy
-- =====================================================================
-- 1. Other people could read your email and your AI notes.
--    profiles_select_authenticated is `using (true)` and every column was
--    readable, so ANY signed-in user could run
--        select display_email, ai_business_context from profiles
--    and harvest the e-mail address of every account. (The profile screen
--    even says an account's details are locked and its phone number is
--    never shown.) Reads are now column-restricted: the sensitive columns
--    are only reachable through get_my_profile(), which returns the
--    caller's OWN row.
--
-- 2. "Show when I'm online". A new `show_presence` flag. While it is off the
--    server stores `offline` and no last-seen time, whatever the client says
--    (update_presence_status), so other people see neither "online" nor
--    "last seen". Not reciprocal: hiding yours does not hide theirs.
--    `status` / `last_seen_at` can no longer be written directly, only
--    through update_presence_status, so an old or modified client cannot
--    bypass the setting.
-- ---------------------------------------------------------------------

-- ---- 1. column-level reads ------------------------------------------
-- Table-level SELECT must go first: a column grant is additive and would
-- otherwise change nothing.
revoke select on public.profiles from anon, authenticated;

grant select (
  id, username, avatar_url, avatar_color, bio, theme,
  status, last_seen_at, onboarding_step, onboarding_completed_at,
  created_at, updated_at
) on public.profiles to authenticated;

-- ---- 2. presence visibility -----------------------------------------
alter table public.profiles
  add column show_presence boolean not null default true;

-- NULL now means "hidden / unknown".
alter table public.profiles
  alter column last_seen_at drop not null;

revoke update (status, last_seen_at) on public.profiles from authenticated;

create or replace function public.update_presence_status(p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if p_status not in ('online', 'offline', 'away') then
    raise exception 'invalid_status';
  end if;

  update public.profiles
  set status       = case when show_presence then p_status else 'offline' end,
      last_seen_at = case when show_presence then now() else null end
  where id = auth.uid();
end;
$$;

revoke all on function public.update_presence_status(text) from public, anon;
grant execute on function public.update_presence_status(text) to authenticated;

create or replace function public.set_presence_visibility(p_visible boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if p_visible is null then
    raise exception 'invalid_visibility';
  end if;

  -- Hiding takes effect immediately: wipe what others could already see.
  update public.profiles
  set show_presence = p_visible,
      status        = 'offline',
      last_seen_at  = case when p_visible then now() else null end
  where id = auth.uid();
end;
$$;

revoke all on function public.set_presence_visibility(boolean) from public, anon;
grant execute on function public.set_presence_visibility(boolean) to authenticated;

-- ---- the caller's own profile, sensitive fields included ---------------
create or replace function public.get_my_profile()
returns table (
  id uuid,
  username text,
  display_email text,
  bio text,
  avatar_color text,
  theme text,
  show_presence boolean,
  ai_business_mode_enabled boolean,
  ai_business_context text,
  onboarding_completed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.username::text,
    p.display_email,
    p.bio,
    p.avatar_color,
    p.theme,
    p.show_presence,
    p.ai_business_mode_enabled,
    p.ai_business_context,
    p.onboarding_completed_at
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;
