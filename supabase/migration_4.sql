-- Run once on an existing project (after migrations 2 and 3). Safe to re-run.
-- 1. Multiple assignees (replaces the single assignee_id column)
alter table public.tasks add column if not exists assignee_ids uuid[] not null default '{}';
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'assignee_id') then
    execute 'update public.tasks set assignee_ids = array[assignee_id] where assignee_id is not null';
  end if;
end $$;
drop policy if exists "own tasks" on public.tasks;
alter table public.tasks drop column if exists assignee_id;
create policy "own tasks" on public.tasks for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and not exists (
    select 1 from unnest(assignee_ids) a
    where not exists (select 1 from public.members m where m.id = a and m.user_id = auth.uid())));
grant select, insert, update, delete on public.tasks to authenticated;

-- 2. Activity log. Rows are written only by triggers, so users can read but never forge history.
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  text text not null,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists activity_task_id_idx on public.activity (task_id);
alter table public.activity enable row level security;
drop policy if exists "read own activity" on public.activity;
create policy "read own activity" on public.activity for select to authenticated using (user_id = auth.uid());
grant select on public.activity to authenticated;

create or replace function public.status_label(s text) returns text language sql immutable as
$$ select case s when 'todo' then 'To Do' else initcap(replace(s, '_', ' ')) end $$;

create or replace function public.log_act(t uuid, u uuid, x text) returns void language sql security definer set search_path = public as
$$ insert into public.activity (task_id, user_id, text) values (t, u, x) $$;
revoke all on function public.log_act(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.log_task_activity() returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if tg_op = 'INSERT' then
    perform log_act(new.id, new.user_id, 'Created this task');
    return new;
  end if;
  if new.status is distinct from old.status then
    perform log_act(new.id, new.user_id, format('Moved from %s → %s', status_label(old.status), status_label(new.status)));
  end if;
  if new.title is distinct from old.title then perform log_act(new.id, new.user_id, format('Renamed to "%s"', new.title)); end if;
  if new.description is distinct from old.description then perform log_act(new.id, new.user_id, 'Edited the description'); end if;
  if new.priority is distinct from old.priority then perform log_act(new.id, new.user_id, format('Priority changed from %s to %s', old.priority, new.priority)); end if;
  if new.due_date is distinct from old.due_date then
    perform log_act(new.id, new.user_id, case when new.due_date is null then 'Cleared the due date' else format('Due date set to %s', to_char(new.due_date, 'Mon DD')) end);
  end if;
  if new.labels is distinct from old.labels then perform log_act(new.id, new.user_id, 'Updated labels'); end if;
  if new.assignee_ids is distinct from old.assignee_ids then
    select string_agg(name, ', ' order by name) into who from members where id = any(new.assignee_ids);
    perform log_act(new.id, new.user_id, case when who is null then 'Cleared all assignees' else 'Assigned to ' || who end);
  end if;
  return new;
end $$;
drop trigger if exists task_activity on public.tasks;
create trigger task_activity after insert or update on public.tasks for each row execute function public.log_task_activity();

-- 3. Removing a member also removes them from every task.
create or replace function public.members_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.tasks set assignee_ids = array_remove(assignee_ids, old.id) where old.id = any(assignee_ids);
  return old;
end $$;
drop trigger if exists members_cleanup on public.members;
create trigger members_cleanup before delete on public.members for each row execute function public.members_cleanup();

notify pgrst, 'reload schema';
