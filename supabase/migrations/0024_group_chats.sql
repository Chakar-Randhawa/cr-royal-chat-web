create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);
create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index idx_group_members_user on public.group_members (user_id);
create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index idx_group_messages_group on public.group_messages (group_id, created_at desc);

create function public.is_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_satisfied() and exists
    (select 1 from public.group_members where group_id = p_group and user_id = auth.uid());
$$;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
revoke all on public.groups, public.group_members, public.group_messages from anon, authenticated;
grant select on public.groups, public.group_members, public.group_messages to authenticated;
grant insert (group_id, content) on public.group_messages to authenticated;

create policy groups_select on public.groups for select to authenticated using (public.is_group_member(id));
create policy group_members_select on public.group_members for select to authenticated using (public.is_group_member(group_id));
create policy group_messages_select on public.group_messages for select to authenticated using (public.is_group_member(group_id));
create policy group_messages_insert on public.group_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_group_member(group_id));

create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null or not public.mfa_satisfied() then raise exception 'not_allowed'; end if;
  insert into public.groups (name) values (btrim(p_name)) returning id into v_id;
  insert into public.group_members (group_id, user_id, role) values (v_id, auth.uid(), 'admin');
  return v_id;
end $$;

create function public.add_group_member(p_group uuid, p_username text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  perform 1 from public.groups where id = p_group for update;
  if not public.is_group_member(p_group) or not exists (select 1 from public.group_members
      where group_id = p_group and user_id = auth.uid() and role = 'admin') then
    raise exception 'not_admin';
  end if;
  select id into v_user from public.profiles where username = p_username::citext;
  -- Blocked (either way) reads the same as unknown, so a block is not revealed.
  if v_user is null or exists (select 1 from public.blocked_users
      where (blocker_id = auth.uid() and blocked_id = v_user) or (blocker_id = v_user and blocked_id = auth.uid())) then
    raise exception 'user_not_found';
  end if;
  if (select count(*) from public.group_members where group_id = p_group) >= 100 then raise exception 'group_full'; end if;
  insert into public.group_members (group_id, user_id) values (p_group, v_user) on conflict do nothing;
end $$;

-- An admin can remove anyone; anyone can remove themselves (leave).
create function public.remove_group_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.groups where id = p_group for update;
  if not public.is_group_member(p_group) or (p_user <> auth.uid() and not exists (select 1 from public.group_members
      where group_id = p_group and user_id = auth.uid() and role = 'admin')) then
    raise exception 'not_admin';
  end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
end $$;

-- Also covers account deletion: never leave a group empty or without an admin.
create function public.tidy_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
  elsif not exists (select 1 from public.group_members where group_id = old.group_id and role = 'admin') then
    update public.group_members set role = 'admin'
    where group_id = old.group_id and user_id =
      (select user_id from public.group_members where group_id = old.group_id order by joined_at, user_id limit 1);
  end if;
  return null;
end $$;
create trigger trg_tidy_group after delete on public.group_members for each row execute function public.tidy_group();

revoke all on function public.is_group_member(uuid), public.create_group(text),
  public.add_group_member(uuid, text), public.remove_group_member(uuid, uuid) from public, anon;
grant execute on function public.is_group_member(uuid), public.create_group(text),
  public.add_group_member(uuid, text), public.remove_group_member(uuid, uuid) to authenticated;

alter publication supabase_realtime add table public.group_messages;
