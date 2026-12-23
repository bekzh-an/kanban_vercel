import { useDraggable } from '@dnd-kit/core';
import type { Member, Task } from './db';

export const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD
const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
export const Label = ({ name, active, ...p }: { name: string; active?: boolean } & React.HTMLAttributes<HTMLElement>) => (
  <span {...p} className={`label ${active ? 'on' : ''}`} style={{ '--h': hue(name) } as React.CSSProperties}>{name}</span>
);
export const Avatar = ({ m }: { m: Member }) => <span className="avatar" title={m.name} style={{ background: m.color }}>{m.name.trim()[0]?.toUpperCase()}</span>;

export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function due(t: Task) {
  if (!t.due_date) return null;
  const days = Math.round((Date.parse(t.due_date) - Date.parse(today())) / 864e5);
  const date = new Date(t.due_date + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (t.status === 'done') return { tone: '', text: date };
  if (days < 0) return { tone: 'late', text: `Overdue · ${date}` };
  if (days <= 2) return { tone: 'soon', text: days === 0 ? 'Due today' : `Due ${date}` };
  return { tone: '', text: date };
}

export function CardBody({ task, member, comments = 0 }: { task: Task; member?: Member; comments?: number }) {
  const d = due(task);
  return (<>
    {task.labels.length > 0 && <div className="row">{task.labels.map(l => <Label key={l} name={l} />)}</div>}
    <h3>{task.title}</h3>
    {task.description && <p>{task.description}</p>}
    <footer>
      <span className={`dot ${task.priority}`} title={`${task.priority} priority`} />
      {d && <span className={`tag ${d.tone}`}>📅 {d.text}</span>}
      {comments > 0 && <span className="tag">💬 {comments}</span>}
      {member && <Avatar m={member} />}
    </footer>
  </>);
}

export function Card({ task, member, comments, onOpen }: { task: Task; member?: Member; comments?: number; onOpen: () => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: task.id });
  return (
    <article ref={setNodeRef} {...listeners} {...attributes} onClick={onOpen}
      onKeyDown={e => e.key === 'Enter' && onOpen()} className={isDragging ? 'card ghost' : 'card'}>
      <CardBody task={task} member={member} comments={comments} />
    </article>
  );
}
