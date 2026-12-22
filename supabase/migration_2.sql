-- Run once on an existing project: adds team members, assignees and labels.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  color text not null default '#3346c9',
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;
create policy "own members" on public.members for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.members to authenticated;

alter table public.tasks
  add column labels text[] not null default '{}',
  add column assignee_id uuid references public.members(id) on delete set null;

-- Tasks may only be assigned to the user's own members.
drop policy "own tasks" on public.tasks;
create policy "own tasks" on public.tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (assignee_id is null or exists
    (select 1 from public.members m where m.id = assignee_id and m.user_id = auth.uid())));
