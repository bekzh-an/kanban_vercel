import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export const COLUMNS = [
  { id: 'todo', label: 'To Do' }, { id: 'in_progress', label: 'In Progress' },
  { id: 'in_review', label: 'In Review' }, { id: 'done', label: 'Done' },
] as const;
export type Status = (typeof COLUMNS)[number]['id'];
export type Priority = 'low' | 'normal' | 'high';
export type Draft = { title: string; description: string | null; status: Status; priority: Priority; due_date: string | null };
export type Task = Draft & { id: string; created_at: string };

export async function loadTasks(): Promise<Task[]> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  }
  const { data, error } = await supabase.from('tasks').select('*').order('created_at');
  if (error) throw error;
  return data;
}
