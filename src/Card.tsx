import { useDraggable } from '@dnd-kit/core';
import type { Task } from './db';

export const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD

function due(t: Task) {
  if (!t.due_date) return null;
  const days = Math.round((Date.parse(t.due_date) - Date.parse(today())) / 864e5);
  const date = new Date(t.due_date + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (t.status === 'done') return { tone: '', text: date };
  if (days < 0) return { tone: 'late', text: `Overdue, ${date}` };
  if (days <= 2) return { tone: 'soon', text: `Due ${days === 0 ? 'today' : date}` };
  return { tone: '', text: `Due ${date}` };
}

export function CardBody({ task }: { task: Task }) {
  const d = due(task);
  return (<>
    <h3>{task.title}</h3>
    {task.description && <p>{task.description}</p>}
    <footer>
      {task.priority !== 'normal' && <span className={`tag ${task.priority}`}>{task.priority} priority</span>}
      {d && <span className={`tag ${d.tone}`}>{d.text}</span>}
    </footer>
  </>);
}

export function Card({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: task.id });
  return (
    <article ref={setNodeRef} {...listeners} {...attributes} onClick={onOpen}
      onKeyDown={e => e.key === 'Enter' && onOpen()} className={isDragging ? 'card ghost' : 'card'}>
      <CardBody task={task} />
    </article>
  );
}
