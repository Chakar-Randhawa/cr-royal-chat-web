-- Projects without Supabase's automatic Data API grants need these, otherwise
-- every server and client request fails with "permission denied".
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant execute on functions to service_role;
-- Signed-in users: only the operations the RLS policies were written for.
grant select on public.ai_business_replies, public.room_participants, public.rooms to authenticated;
grant select, insert on public.messages, public.polls to authenticated;
grant select, insert, delete on public.blocked_users, public.poll_votes, public.room_labels, public.stories to authenticated;
grant select, insert, update, delete on public.labels, public.message_reactions, public.quick_replies, public.user_subscriptions to authenticated;
grant select, insert, update on public.room_settings to authenticated;
