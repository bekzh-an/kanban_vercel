import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { COLUMNS, loadAll, supabase, type Draft, type Member, type Status, type Task, type TaskComment, type Activity } from './db';
import { ago, tint, Avatar, Card, CardBody, Label, today } from './Card';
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
  const [members, setMembers] = useState<Member[]>([]);
  const [team, setTeam] = useState(false);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [activity, setActivity] = useState<Activity[]>([]);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#3346c9');
  const [assignee, setAssignee] = useState('');
  const [label, setLabel] = useState('');
  const [labelText, setLabelText] = useState('');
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
    loadAll().then(r => { setTasks(r.tasks); setMembers(r.members); setComments(r.comments); setActivity(r.activity); }).catch(e => setError(`Couldn't load your board. ${e.message}`)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const create = (status: Status) => {
    setLabelText('');
    setEditing({ title: '', description: '', status, priority: 'normal', due_date: null, labels: [], assignee_ids: [] });
  };

  async function move({ active: a, over }: DragEndEvent) {
    setActive(undefined);
    const task = tasks.find(t => t.id === a.id);
    if (!task || !over || task.status === over.id) return;
    const set = (status: Status) => setTasks(ts => ts.map(t => (t.id === task.id ? { ...t, status } : t)));
    set(over.id as Status); setError('');
    const { error } = await supabase.from('tasks').update({ status: over.id }).eq('id', task.id).select().single();
    if (error) { set(task.status); setError(`Move not saved. ${error.message}`); } else refreshActivity();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing?.title.trim()) return;
    setSaving(true); setError('');
    const { title, description, status, priority, due_date, labels, assignee_ids, id } = editing;
    const row = { title: title.trim(), description, status, priority, due_date, assignee_ids, labels: [...new Set([...labels, ...labelText.split(',').map(l => l.trim()).filter(Boolean)])] };
    const q = id ? supabase.from('tasks').update(row).eq('id', id) : supabase.from('tasks').insert(row);
    const { data, error } = await q.select().single();
    setSaving(false);
    if (error) return setError(`Task not saved. ${error.message}`);
    setTasks(ts => (id ? ts.map(t => (t.id === id ? data : t)) : [...ts, data])); refreshActivity();
    setEditing(null);
  }

  async function remove(id: string) {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) return setError(`Task not deleted. ${error.message}`);
    setTasks(ts => ts.filter(t => t.id !== id)); setComments(cs => cs.filter(c => c.task_id !== id)); setEditing(null);
  }

  async function addMember(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const { data, error } = await supabase.from('members').insert({ name: newName.trim(), color: newColor }).select('id,name,color').single();
    if (error) return setError(`Member not added. ${error.message}`);
    setMembers(ms => [...ms, data]); setNewName('');
  }
  async function removeMember(id: string) {
    const { error } = await supabase.from('members').delete().eq('id', id);
    if (error) return setError(`Member not removed. ${error.message}`);
    setMembers(ms => ms.filter(m => m.id !== id));
    setTasks(ts => ts.map(t => ({ ...t, assignee_ids: t.assignee_ids.filter(a => a !== id) })));
  }

  const refreshActivity = () => { supabase.from('activity').select('id,task_id,text,created_at').order('created_at').then(({ data }) => data && setActivity(data)); };
  const taskActivity = editing?.id ? activity.filter(a => a.task_id === editing.id).slice().reverse() : [];
  const taskComments = editing?.id ? comments.filter(c => c.task_id === editing.id) : [];
  async function addComment() {
    const body = commentText.trim();
    if (!editing?.id || !body) return;
    setError('');
    const { data, error } = await supabase.from('comments').insert({ task_id: editing.id, body }).select('id,task_id,body,created_at').single();
    if (error) return setError(`Comment not posted. ${error.message}`);
    setComments(cs => [...cs, data]); setCommentText('');
  }
  async function removeComment(id: string) {
    const { error } = await supabase.from('comments').delete().eq('id', id);
    if (error) return setError(`Comment not deleted. ${error.message}`);
    setComments(cs => cs.filter(c => c.id !== id));
  }

  const allLabels = [...new Set(tasks.flatMap(t => t.labels))].sort();
  const shown = tasks.filter(t => t.title.toLowerCase().includes(query.toLowerCase()) && (!priority || t.priority === priority)
    && (!assignee || t.assignee_ids.includes(assignee)) && (!label || t.labels.includes(label)));
  const done = tasks.filter(t => t.status === 'done').length;
  const late = tasks.filter(t => t.status !== 'done' && t.due_date && t.due_date < today()).length;
  const set = (patch: Partial<Draft>) => setEditing(d => d && { ...d, ...patch });

  return (
    <main>
      <div className="top">
        <div><h1>Task board</h1><div className="progress" aria-hidden><i style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} /></div><div className="stats">{tasks.length} total, {done} done, <b className={late ? 'late' : ''}>{late} overdue</b></div></div>
        <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Filter by priority" value={priority} onChange={e => setPriority(e.target.value)}>
          <option value="">All priorities</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option>
        </select>
        <select aria-label="Filter by assignee" value={assignee} onChange={e => setAssignee(e.target.value)}>
          <option value="">Everyone</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button onClick={() => setTeam(true)}>Team{members.length ? ` (${members.length})` : ''}</button>
        <button className="primary" disabled={loading} onClick={() => create('todo')}>New task</button>
      </div>
      {allLabels.length > 0 && <div className="row filters">Labels {allLabels.map(l => <Label key={l} name={l} active={label === l} role="button" tabIndex={0} onClick={() => setLabel(label === l ? '' : l)} onKeyDown={e => e.key === 'Enter' && setLabel(label === l ? '' : l)} />)}{label && <button className="link" onClick={() => setLabel('')}>Clear</button>}</div>}
      {error && !editing && <div className="error" role="alert">{error} <button onClick={load}>Reload</button></div>}
      {loading ? <div className="board">{COLUMNS.map(c => <div key={c.id} className="column skeleton" />)}</div> : (
        <DndContext sensors={sensors} onDragStart={e => setActive(tasks.find(t => t.id === e.active.id))} onDragEnd={move} onDragCancel={() => setActive(undefined)}>
          <div className="board">
            {COLUMNS.map(c => {
              const list = shown.filter(t => t.status === c.id);
              return (
                <Column key={c.id} {...c} count={list.length} onAdd={() => create(c.id)}>
                  {list.map(t => <Card key={t.id} task={t} members={members.filter(m => t.assignee_ids.includes(m.id))} comments={comments.filter(c => c.task_id === t.id).length} onOpen={() => { setLabelText(''); setCommentText(''); setEditing(t); }} />)}
                </Column>
              );
            })}
          </div>
          <DragOverlay>{active && <article className={`card lifted ${tint(active.id)}`}><CardBody task={active} members={members.filter(m => active.assignee_ids.includes(m.id))} comments={comments.filter(c => c.task_id === active.id).length} /></article>}</DragOverlay>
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
            <div className="assign"><span>Assignees</span>{members.length === 0 && <small>Add team members first.</small>}<div className="row">{members.map(m => { const on = editing.assignee_ids.includes(m.id); return <button type="button" key={m.id} className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => set({ assignee_ids: on ? editing.assignee_ids.filter(a => a !== m.id) : [...editing.assignee_ids, m.id] })}><Avatar m={m} />{m.name}</button>; })}</div></div>
            <label>Labels (comma separated)<input placeholder="Bug, Design" value={labelText} onChange={e => setLabelText(e.target.value)} />{editing.labels.length > 0 && <div className="row">{editing.labels.map(l => <Label key={l} name={l} active role="button" title="Click to remove" onClick={() => set({ labels: editing.labels.filter(x => x !== l) })} />)}</div>}</label>
            <label>Due date<input type="date" value={editing.due_date ?? ''} onChange={e => set({ due_date: e.target.value || null })} /></label>
            {editing.id && (
              <section className="comments">
                <h2>Comments ({taskComments.length})</h2>
                {taskComments.length === 0 && <div className="empty">No comments yet. Start the conversation.</div>}
                {taskComments.map(c => (
                  <div key={c.id} className="comment">
                    <p>{c.body}</p>
                    <small title={new Date(c.created_at).toLocaleString()}>{ago(c.created_at)} · <button type="button" className="link" onClick={() => removeComment(c.id)}>Delete</button></small>
                  </div>
                ))}
                <textarea rows={2} aria-label="New comment" placeholder="Write a comment (Ctrl+Enter to post)" value={commentText} onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); addComment(); } }} />
                <button type="button" disabled={!commentText.trim()} onClick={addComment}>Post comment</button>
              </section>
            )}
            {editing.id && (
              <section className="comments">
                <h2>Activity</h2>
                {taskActivity.length === 0 && <small>No activity yet.</small>}
                <ol className="timeline">{taskActivity.map(a => <li key={a.id}>{a.text} <small title={new Date(a.created_at).toLocaleString()}>· {ago(a.created_at)}</small></li>)}</ol>
              </section>
            )}
            <div className="actions">
              {editing.id && <button type="button" className="late" onClick={() => confirm('Delete this task?') && remove(editing.id!)}>Delete</button>}
              <button type="button" onClick={() => setEditing(null)}>Cancel</button>
              <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save task'}</button>
            </div>
          </form>
        </div>
      )}
      {team && (
        <div className="scrim" onKeyDown={e => e.key === 'Escape' && setTeam(false)}>
          <form onSubmit={addMember}>
            <h2>Team members</h2>
            {error && <div className="error" role="alert">{error}</div>}
            {members.length === 0 && <div className="empty">No members yet. Add someone to assign tasks.</div>}
            {members.map(m => <div key={m.id} className="member"><Avatar m={m} />{m.name}<button type="button" className="link" onClick={() => removeMember(m.id)}>Remove</button></div>)}
            <div className="row"><input required autoFocus placeholder="Name" value={newName} onChange={e => setNewName(e.target.value)} /><input type="color" aria-label="Colour" value={newColor} onChange={e => setNewColor(e.target.value)} /><button className="primary">Add</button></div>
            <div className="actions"><button type="button" onClick={() => setTeam(false)}>Done</button></div>
          </form>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
