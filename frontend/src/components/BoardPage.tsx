import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, UnauthorizedError } from '../api';
import type { Project, Task, TaskPriority, TaskStatus } from '../types';

interface BoardPageProps {
  project: Project;
  onBack: () => void;
  onLogout: () => void;
}

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
];

const STATUS_ORDER: TaskStatus[] = ['todo', 'in_progress', 'done'];

function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return 'No due date';
  return `Due ${new Date(dueDate).toLocaleDateString()}`;
}

function isOverdue(task: Task): boolean {
  if (!task.due_date || task.status === 'done') return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(task.due_date) < today;
}

export default function BoardPage({ project, onBack, onLogout }: BoardPageProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [dueBefore, setDueBefore] = useState('');
  const [dueAfter, setDueAfter] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editDueDate, setEditDueDate] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listTasks(project.id, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        priority: priorityFilter === 'all' ? undefined : priorityFilter,
        search: search.trim() || undefined,
        due_before: dueBefore || undefined,
        due_after: dueAfter || undefined,
      });
      setTasks(data);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [project.id, statusFilter, priorityFilter, search, dueBefore, dueAfter]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const task = await api.createTask(project.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        due_date: dueDate || null,
      });
      setTasks((prev) => [task, ...prev]);
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDate('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setCreating(false);
    }
  }

  async function moveTask(task: Task, direction: -1 | 1) {
    const index = STATUS_ORDER.indexOf(task.status);
    const next = STATUS_ORDER[index + direction];
    if (!next) return;
    try {
      const updated = await api.updateTask(task.id, { status: next });
      setTasks((prev) => prev.map((item) => (item.id === task.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to move task.');
    }
  }

  async function changeStatus(task: Task, status: TaskStatus) {
    if (status === task.status) return;
    try {
      const updated = await api.updateTask(task.id, { status });
      setTasks((prev) => prev.map((item) => (item.id === task.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  }

  function startEditing(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setEditPriority(task.priority);
    setEditDueDate(task.due_date ? task.due_date.slice(0, 10) : '');
  }

  async function saveEdit(task: Task) {
    try {
      const updated = await api.updateTask(task.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        priority: editPriority,
        due_date: editDueDate || null,
      });
      setTasks((prev) => prev.map((item) => (item.id === task.id ? updated : item)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    }
  }

  async function handleDelete(task: Task) {
    if (!window.confirm(`Delete task "${task.title}"?`)) {
      return;
    }
    try {
      await api.deleteTask(task.id);
      setTasks((prev) => prev.filter((item) => item.id !== task.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  }

  function tasksFor(status: TaskStatus): Task[] {
    return tasks.filter((task) => task.status === status);
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <button type="button" className="button-link" onClick={onBack}>
            &larr; All projects
          </button>
          <h1>{project.name}</h1>
          {project.description && <p className="header-user">{project.description}</p>}
        </div>
        <button type="button" className="button-secondary" onClick={onLogout}>
          Log out
        </button>
      </header>

      <main className="board-layout">
        <section className="card create-task-card">
          <h2>New task</h2>
          <form onSubmit={handleCreate} className="task-form">
            <label className="field-wide">
              Title
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Draft the landing page copy"
                required
              />
            </label>
            <label className="field-wide">
              Description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Add details (optional)"
                rows={2}
              />
            </label>
            <label>
              Priority
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as TaskPriority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label>
              Due date
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
            <button type="submit" className="button-primary" disabled={creating}>
              {creating ? 'Adding...' : 'Add task'}
            </button>
          </form>
        </section>

        <section className="filters-row card">
          <label>
            Search
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks..."
            />
          </label>
          <label>
            Priority
            <select
              value={priorityFilter}
              onChange={(event) =>
                setPriorityFilter(event.target.value as 'all' | TaskPriority)
              }
            >
              <option value="all">All priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            Status
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as 'all' | TaskStatus)
              }
            >
              <option value="all">All statuses</option>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="done">Done</option>
            </select>
          </label>
          <label>
            Due after
            <input
              type="date"
              value={dueAfter}
              onChange={(event) => setDueAfter(event.target.value)}
            />
          </label>
          <label>
            Due before
            <input
              type="date"
              value={dueBefore}
              onChange={(event) => setDueBefore(event.target.value)}
            />
          </label>
        </section>

        {error && <p className="error-message" role="alert">{error}</p>}

        {loading ? (
          <p className="muted">Loading tasks...</p>
        ) : tasks.length === 0 ? (
          <div className="empty-state card">
            <p>No tasks yet.</p>
            <p className="muted">
              {search || priorityFilter !== 'all' || statusFilter !== 'all' || dueBefore || dueAfter
                ? 'No tasks match the current filters. Try clearing them.'
                : 'Add your first task above to get started.'}
            </p>
          </div>
        ) : (
          <div className="board">
            {COLUMNS.map((column) => (
              <section key={column.status} className="board-column">
                <h2>
                  {column.label}
                  <span className="column-count">{tasksFor(column.status).length}</span>
                </h2>
                {tasksFor(column.status).length === 0 ? (
                  <p className="muted column-empty">No tasks here.</p>
                ) : (
                  <ul className="task-list">
                    {tasksFor(column.status).map((task) => (
                      <li key={task.id} className="card task-card">
                        {editingId === task.id ? (
                          <form
                            className="stacked-form"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void saveEdit(task);
                            }}
                          >
                            <label>
                              Title
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(event) => setEditTitle(event.target.value)}
                                required
                              />
                            </label>
                            <label>
                              Description
                              <textarea
                                value={editDescription}
                                onChange={(event) => setEditDescription(event.target.value)}
                                rows={2}
                              />
                            </label>
                            <label>
                              Priority
                              <select
                                value={editPriority}
                                onChange={(event) =>
                                  setEditPriority(event.target.value as TaskPriority)
                                }
                              >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                              </select>
                            </label>
                            <label>
                              Due date
                              <input
                                type="date"
                                value={editDueDate}
                                onChange={(event) => setEditDueDate(event.target.value)}
                              />
                            </label>
                            <div className="form-actions">
                              <button type="submit" className="button-primary">
                                Save
                              </button>
                              <button
                                type="button"
                                className="button-secondary"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="task-header">
                              <span className="task-title">{task.title}</span>
                              <span className={`badge badge-${task.priority}`}>
                                {task.priority}
                              </span>
                            </div>
                            {task.description && (
                              <p className="task-description">{task.description}</p>
                            )}
                            <p className={`task-due ${isOverdue(task) ? 'overdue' : ''}`}>
                              {formatDueDate(task.due_date)}
                              {isOverdue(task) ? ' (overdue)' : ''}
                            </p>
                            <div className="task-actions">
                              <div className="move-controls">
                                <button
                                  type="button"
                                  onClick={() => void moveTask(task, -1)}
                                  disabled={task.status === 'todo'}
                                  aria-label="Move to previous column"
                                >
                                  &larr;
                                </button>
                                <select
                                  value={task.status}
                                  onChange={(event) =>
                                    void changeStatus(task, event.target.value as TaskStatus)
                                  }
                                  aria-label="Task status"
                                >
                                  <option value="todo">To do</option>
                                  <option value="in_progress">In progress</option>
                                  <option value="done">Done</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => void moveTask(task, 1)}
                                  disabled={task.status === 'done'}
                                  aria-label="Move to next column"
                                >
                                  &rarr;
                                </button>
                              </div>
                              <div className="task-edit-controls">
                                <button type="button" onClick={() => startEditing(task)}>
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="danger-text"
                                  onClick={() => void handleDelete(task)}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
