-- Run once on an existing project: adds task comments. Safe to re-run.
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  body text not null check (length(trim(body)) > 0 and length(body) <= 2000),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists comments_task_id_idx on public.comments (task_id);
alter table public.comments enable row level security;
drop policy if exists "own comments" on public.comments;
-- Comments may only be written on the user's own tasks.
create policy "own comments" on public.comments for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists
    (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid()));
grant select, insert, update, delete on public.comments to authenticated;
notify pgrst, 'reload schema';
