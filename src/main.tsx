import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { COLUMNS, loadTasks, supabase, type Draft, type Status, type Task } from './db';
import { Card, CardBody, today } from './Card';
import './styles.css';

function Column({ id, label, count, onAdd, children }: { id: Status; label: string; count: number; onAdd: () => void; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section ref={setNodeRef} className={`column ${id} ${isOver ? 'over' : ''}`}>
      <header><h2>{label}</h2><span>{count}</span><button aria-label={`Add task to ${label}`} onClick={onAdd}>+</button></header>
      {children}
      {count === 0 && <div className="empty">Drag a task here or press +</div>}
    </section>
  );
}

function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState('');
  const [editing, setEditing] = useState<(Draft & { id?: string }) | null>(null);
  const [active, setActive] = useState<Task>();
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const load = () => {
    setLoading(true); setError('');
    loadTasks().then(setTasks).catch(e => setError(`Couldn't load your board. ${e.message}`)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const create = (status: Status) => setEditing({ title: '', description: '', status, priority: 'normal', due_date: null });

  async function move({ active: a, over }: DragEndEvent) {
    setActive(undefined);
    const task = tasks.find(t => t.id === a.id);
    if (!task || !over || task.status === over.id) return;
    const set = (status: Status) => setTasks(ts => ts.map(t => (t.id === task.id ? { ...t, status } : t)));
    set(over.id as Status); setError('');
    const { error } = await supabase.from('tasks').update({ status: over.id }).eq('id', task.id).select().single();
    if (error) { set(task.status); setError(`Move not saved. ${error.message}`); }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing?.title.trim()) return;
    setSaving(true); setError('');
    const { title, description, status, priority, due_date, id } = editing;
    const row = { title: title.trim(), description, status, priority, due_date };
    const q = id ? supabase.from('tasks').update(row).eq('id', id) : supabase.from('tasks').insert(row);
    const { data, error } = await q.select().single();
    setSaving(false);
    if (error) return setError(`Task not saved. ${error.message}`);
    setTasks(ts => (id ? ts.map(t => (t.id === id ? data : t)) : [...ts, data]));
    setEditing(null);
  }

  async function remove(id: string) {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) return setError(`Task not deleted. ${error.message}`);
    setTasks(ts => ts.filter(t => t.id !== id)); setEditing(null);
  }

  const shown = tasks.filter(t => t.title.toLowerCase().includes(query.toLowerCase()) && (!priority || t.priority === priority));
  const done = tasks.filter(t => t.status === 'done').length;
  const late = tasks.filter(t => t.status !== 'done' && t.due_date && t.due_date < today()).length;
  const set = (patch: Partial<Draft>) => setEditing(d => d && { ...d, ...patch });

  return (
    <main>
      <div className="top">
        <div><h1>Task board</h1><div className="stats">{tasks.length} total, {done} done, <b className={late ? 'late' : ''}>{late} overdue</b></div></div>
        <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Filter by priority" value={priority} onChange={e => setPriority(e.target.value)}>
          <option value="">All priorities</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
        </select>
        <button className="primary" disabled={loading} onClick={() => create('todo')}>New task</button>
      </div>
      {error && !editing && <div className="error" role="alert">{error} <button onClick={load}>Reload</button></div>}
      {loading ? <div className="board">{COLUMNS.map(c => <div key={c.id} className="column skeleton" />)}</div> : (
        <DndContext sensors={sensors} onDragStart={e => setActive(tasks.find(t => t.id === e.active.id))} onDragEnd={move} onDragCancel={() => setActive(undefined)}>
          <div className="board">
            {COLUMNS.map(c => {
              const list = shown.filter(t => t.status === c.id);
              return (
                <Column key={c.id} {...c} count={list.length} onAdd={() => create(c.id)}>
                  {list.map(t => <Card key={t.id} task={t} onOpen={() => setEditing(t)} />)}
                </Column>
              );
            })}
          </div>
          <DragOverlay>{active && <article className="card lifted"><CardBody task={active} /></article>}</DragOverlay>
        </DndContext>
      )}
      {editing && (
        <div className="scrim" onKeyDown={e => e.key === 'Escape' && setEditing(null)}>
          <form onSubmit={save}>
            <h2>{editing.id ? 'Edit task' : 'New task'}</h2>
            {error && <div className="error" role="alert">{error}</div>}
            <label>Title<input autoFocus required value={editing.title} onChange={e => set({ title: e.target.value })} /></label>
            <label>Description<textarea rows={3} value={editing.description ?? ''} onChange={e => set({ description: e.target.value })} /></label>
            <label>Status<select value={editing.status} onChange={e => set({ status: e.target.value as Status })}>{COLUMNS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <label>Priority<select value={editing.priority} onChange={e => set({ priority: e.target.value as Draft['priority'] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
            <label>Due date<input type="date" value={editing.due_date ?? ''} onChange={e => set({ due_date: e.target.value || null })} /></label>
            <div className="actions">
              {editing.id && <button type="button" className="late" onClick={() => confirm('Delete this task?') && remove(editing.id!)}>Delete</button>}
              <button type="button" onClick={() => setEditing(null)}>Cancel</button>
              <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save task'}</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
