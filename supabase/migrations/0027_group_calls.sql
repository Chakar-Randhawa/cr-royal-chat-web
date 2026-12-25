-- Signaling for group calls runs on private Realtime channels named
-- "groupcall:<group id>"; only members of that group may use them.
create function public.can_use_group_call(p_topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_topic !~ '^groupcall:[0-9a-f-]{36}$' then return false; end if;
  return public.is_group_member(substr(p_topic, 11)::uuid);
end $$;
revoke all on function public.can_use_group_call(text) from public, anon;
grant execute on function public.can_use_group_call(text) to authenticated;

create policy group_call_receive on realtime.messages for select to authenticated
  using (public.can_use_group_call(realtime.topic()));
create policy group_call_send on realtime.messages for insert to authenticated
  with check (public.can_use_group_call(realtime.topic()));
