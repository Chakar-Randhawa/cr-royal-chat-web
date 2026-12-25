alter table public.group_messages
  add column media jsonb,
  add column reply_to uuid references public.group_messages(id) on delete set null,
  drop constraint group_messages_content_check,
  add constraint group_messages_body check (
    char_length(content) <= 4000 and (media is not null or char_length(btrim(content)) > 0)),
  -- Media must be a file in the sender's own upload folder.
  add constraint group_messages_media check (media is null or coalesce(
    media->>'url' like 'https://%/storage/v1/object/public/chat-attachments/' || sender_id || '/%', false));
grant insert (media, reply_to) on public.group_messages to authenticated;

drop policy group_messages_insert on public.group_messages;
create policy group_messages_insert on public.group_messages for insert to authenticated with check (
  sender_id = auth.uid() and public.is_group_member(group_id)
  and (reply_to is null or exists (select 1 from public.group_messages r
       where r.id = reply_to and r.group_id = group_messages.group_id)));

create table public.group_reactions (
  message_id uuid not null references public.group_messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  primary key (message_id, user_id)
);
alter table public.group_reactions enable row level security;
revoke all on public.group_reactions from anon, authenticated;
grant select, delete on public.group_reactions to authenticated;
grant insert (message_id, emoji), update (message_id, emoji) on public.group_reactions to authenticated;
-- The subquery is filtered by the caller's RLS: only members can see the message.
create policy group_reactions_select on public.group_reactions for select to authenticated
  using (exists (select 1 from public.group_messages m where m.id = message_id));
create policy group_reactions_write on public.group_reactions for all to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.group_messages m where m.id = message_id))
  with check (user_id = auth.uid() and exists (select 1 from public.group_messages m where m.id = message_id));
alter publication supabase_realtime add table public.group_reactions;

alter table public.group_members add column is_muted boolean not null default false;

create function public.set_group_muted(p_group uuid, p_muted boolean) returns void
language sql security definer set search_path = public as $$
  update public.group_members set is_muted = p_muted
  where group_id = p_group and user_id = auth.uid() and public.is_group_member(p_group);
$$;

create function public.rename_group(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_member(p_group) or not exists (select 1 from public.group_members
      where group_id = p_group and user_id = auth.uid() and role = 'admin') then
    raise exception 'not_admin';
  end if;
  update public.groups set name = btrim(p_name) where id = p_group;
end $$;

create function public.make_group_admin(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.groups where id = p_group for update;
  if not public.is_group_member(p_group) or not exists (select 1 from public.group_members
      where group_id = p_group and user_id = auth.uid() and role = 'admin') then
    raise exception 'not_admin';
  end if;
  update public.group_members set role = 'admin' where group_id = p_group and user_id = p_user;
end $$;

revoke all on function public.set_group_muted(uuid, boolean), public.rename_group(uuid, text),
  public.make_group_admin(uuid, uuid) from public, anon;
grant execute on function public.set_group_muted(uuid, boolean), public.rename_group(uuid, text),
  public.make_group_admin(uuid, uuid) to authenticated;
