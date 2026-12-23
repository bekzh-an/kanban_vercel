import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export const COLUMNS = [
  { id: 'todo', label: 'To Do' }, { id: 'in_progress', label: 'In Progress' },
  { id: 'in_review', label: 'In Review' }, { id: 'done', label: 'Done' },
] as const;
export type Status = (typeof COLUMNS)[number]['id'];
export type Priority = 'low' | 'normal' | 'high';
export type Draft = { title: string; description: string | null; status: Status; priority: Priority; due_date: string | null; labels: string[]; assignee_ids: string[] };
export type Member = { id: string; name: string; color: string };
export type Activity = { id: string; task_id: string; text: string; created_at: string };
export type TaskComment = { id: string; task_id: string; body: string; created_at: string };
export type Task = Draft & { id: string; created_at: string };

export async function loadAll(): Promise<{ tasks: Task[]; members: Member[]; comments: TaskComment[]; activity: Activity[] }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  }
  const [t, m, c, a] = await Promise.all([
    supabase.from('tasks').select('*').order('created_at'),
    supabase.from('members').select('id,name,color').order('created_at'),
    supabase.from('comments').select('id,task_id,body,created_at').order('created_at'),
    supabase.from('activity').select('id,task_id,text,created_at').order('created_at'),
  ]);
  if (t.error) throw t.error;
  if (m.error) throw m.error;
  return { tasks: t.data, members: m.data, comments: c.error ? [] : c.data, activity: a.error ? [] : a.data };
}
