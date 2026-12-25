-- 2FA everywhere: every REST/RPC request (including security definer
-- functions) from an account with 2FA must come from an aal2 session.
create function public.require_mfa() returns void language plpgsql as $$
begin
  -- Nested: anon has no execute right on mfa_satisfied, so it must not be reached.
  if auth.role() = 'authenticated' then
    if not public.mfa_satisfied() then
      raise exception 'mfa_required' using errcode = '42501';
    end if;
  end if;
end $$;
grant execute on function public.require_mfa() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.require_mfa';

-- Realtime and Storage do not run that hook, so cover them with RLS.
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables
    where rowsecurity and (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects'))
  loop
    execute format('create policy require_mfa on %I.%I as restrictive for all to authenticated
      using (public.mfa_satisfied()) with check (public.mfa_satisfied())', t.schemaname, t.tablename);
  end loop;
end $$;
notify pgrst, 'reload config';

-- Group message edit and delete (own messages; admins may delete any).
alter table public.group_messages add column edited_at timestamptz;
create function public.edit_group_message(p_id uuid, p_content text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.group_messages set content = btrim(p_content), edited_at = now()
  where id = p_id and sender_id = auth.uid() and public.is_group_member(group_id);
  if not found then raise exception 'not_allowed'; end if;
end $$;
create function public.delete_group_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.group_messages m where m.id = p_id and public.is_group_member(m.group_id)
    and (m.sender_id = auth.uid() or exists (select 1 from public.group_members g
      where g.group_id = m.group_id and g.user_id = auth.uid() and g.role = 'admin'));
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- Group photo, kept in the avatars bucket under the group's id.
alter table public.groups add column avatar_path text check (avatar_path like id::text || '/%');
create function public.set_group_photo(p_group uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_member(p_group) or not exists (select 1 from public.group_members
      where group_id = p_group and user_id = auth.uid() and role = 'admin') then
    raise exception 'not_admin';
  end if;
  update public.groups set avatar_path = p_path where id = p_group;
end $$;
create policy avatars_insert_group on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and exists (select 1 from public.group_members g
    where g.group_id::text = (storage.foldername(name))[1] and g.user_id = auth.uid() and g.role = 'admin'));

-- Muted groups no longer count as unread.
create or replace function public.get_my_groups()
returns table (id uuid, name text, unread bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name,
    case when me.is_muted then 0 else (select count(*) from public.group_messages m
      where m.group_id = g.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at) end
  from public.group_members me join public.groups g on g.id = me.group_id
  where me.user_id = auth.uid() and public.mfa_satisfied()
  order by g.created_at;
$$;

revoke all on function public.edit_group_message(uuid, text), public.delete_group_message(uuid),
  public.set_group_photo(uuid, text) from public, anon;
grant execute on function public.edit_group_message(uuid, text), public.delete_group_message(uuid),
  public.set_group_photo(uuid, text) to authenticated;
