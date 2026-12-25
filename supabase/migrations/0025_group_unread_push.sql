alter table public.group_members add column last_read_at timestamptz not null default now();
alter table public.group_messages add column notified_at timestamptz;

create function public.mark_group_read(p_group uuid) returns void
language sql security definer set search_path = public as $$
  update public.group_members set last_read_at = now()
  where group_id = p_group and user_id = auth.uid() and public.is_group_member(p_group);
$$;

create function public.get_my_groups()
returns table (id uuid, name text, unread bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name,
    (select count(*) from public.group_messages m
      where m.group_id = g.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at)
  from public.group_members me join public.groups g on g.id = me.group_id
  where me.user_id = auth.uid() and public.mfa_satisfied()
  order by g.created_at;
$$;

revoke all on function public.mark_group_read(uuid), public.get_my_groups() from public, anon;
grant execute on function public.mark_group_read(uuid), public.get_my_groups() to authenticated;

alter publication supabase_realtime add table public.group_members;
