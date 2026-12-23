-- Fresh install. Existing project? Run migration_2.sql instead.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  color text not null default '#3346c9',
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  status text not null default 'todo' check (status in ('todo','in_progress','in_review','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  due_date date,
  labels text[] not null default '{}',
  assignee_id uuid references public.members(id) on delete set null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.tasks (user_id);
alter table public.members enable row level security;
alter table public.tasks enable row level security;
create policy "own members" on public.members for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Tasks may only be assigned to the user's own members.
create policy "own tasks" on public.tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (assignee_id is null or exists
    (select 1 from public.members m where m.id = assignee_id and m.user_id = auth.uid())));
grant select, insert, update, delete on public.members, public.tasks to authenticated;

-- Comments (also in migration_3.sql)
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
