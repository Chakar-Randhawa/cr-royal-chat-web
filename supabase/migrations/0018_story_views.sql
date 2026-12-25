-- Persisted "seen" state for stories.
create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.story_views enable row level security;
revoke all on public.story_views from anon, authenticated;
grant select, insert on public.story_views to authenticated;

-- A viewer sees their own rows; an author sees who viewed their stories.
create policy story_views_select on public.story_views for select to authenticated using (
  viewer_id = auth.uid()
  or exists (select 1 from public.stories s where s.id = story_id and s.user_id = auth.uid())
);
create policy story_views_insert_own on public.story_views for insert to authenticated with check (
  viewer_id = auth.uid()
  and exists (select 1 from public.stories s where s.id = story_id)
);
