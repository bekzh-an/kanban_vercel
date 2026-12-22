import { useDraggable } from '@dnd-kit/core';
import type { Member, Task } from './db';

export const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD
const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
export const Label = ({ name, active, ...p }: { name: string; active?: boolean } & React.HTMLAttributes<HTMLElement>) => (
  <span {...p} className={`label ${active ? 'on' : ''}`} style={{ '--h': hue(name) } as React.CSSProperties}>{name}</span>
);
export const Avatar = ({ m }: { m: Member }) => <span className="avatar" title={m.name} style={{ background: m.color }}>{m.name.trim()[0]?.toUpperCase()}</span>;

function due(t: Task) {
  if (!t.due_date) return null;
  const days = Math.round((Date.parse(t.due_date) - Date.parse(today())) / 864e5);
  const date = new Date(t.due_date + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (t.status === 'done') return { tone: '', text: date };
  if (days < 0) return { tone: 'late', text: `Overdue · ${date}` };
  if (days <= 2) return { tone: 'soon', text: days === 0 ? 'Due today' : `Due ${date}` };
  return { tone: '', text: date };
}

export function CardBody({ task, member }: { task: Task; member?: Member }) {
  const d = due(task);
  return (<>
    {task.labels.length > 0 && <div className="row">{task.labels.map(l => <Label key={l} name={l} />)}</div>}
    <h3>{task.title}</h3>
    {task.description && <p>{task.description}</p>}
    <footer>
      <span className={`dot ${task.priority}`} title={`${task.priority} priority`} />
      {d && <span className={`tag ${d.tone}`}>📅 {d.text}</span>}
      {member && <Avatar m={member} />}
    </footer>
  </>);
}

export function Card({ task, member, onOpen }: { task: Task; member?: Member; onOpen: () => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: task.id });
  return (
    <article ref={setNodeRef} {...listeners} {...attributes} onClick={onOpen}
      onKeyDown={e => e.key === 'Enter' && onOpen()} className={isDragging ? 'card ghost' : 'card'}>
      <CardBody task={task} member={member} />
    </article>
  );
}
