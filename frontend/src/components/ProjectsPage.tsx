import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, UnauthorizedError } from '../api';
import type { Project, User } from '../types';

interface ProjectsPageProps {
  user: User;
  onOpenProject: (project: Project) => void;
  onLogout: () => void;
}

export default function ProjectsPage({ user, onOpenProject, onLogout }: ProjectsPageProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listProjects()
      .then((data) => {
        if (!cancelled) setProjects(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          if (err instanceof UnauthorizedError) {
            onLogout();
            return;
          }
          setError(err instanceof Error ? err.message : 'Failed to load projects.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const project = await api.createProject({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      setProjects((prev) => [project, ...prev]);
      setName('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(project: Project) {
    if (!window.confirm(`Delete project "${project.name}" and all of its tasks?`)) {
      return;
    }
    setDeletingId(project.id);
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((item) => item.id !== project.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Taskflow</h1>
          <p className="header-user">Signed in as {user.username}</p>
        </div>
        <button type="button" className="button-secondary" onClick={onLogout}>
          Log out
        </button>
      </header>

      <main className="projects-layout">
        <section className="card create-project-card">
          <h2>New project</h2>
          <form onSubmit={handleCreate} className="stacked-form">
            <label>
              Name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Website redesign"
                required
              />
            </label>
            <label>
              Description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What is this project about?"
                rows={3}
              />
            </label>
            <button type="submit" className="button-primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create project'}
            </button>
          </form>
        </section>

        <section className="projects-list-section">
          <h2>Your projects</h2>
          {error && <p className="error-message" role="alert">{error}</p>}
          {loading ? (
            <p className="muted">Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="empty-state">
              <p>No projects yet.</p>
              <p className="muted">Create your first project to start organizing tasks.</p>
            </div>
          ) : (
            <ul className="projects-list">
              {projects.map((project) => (
                <li key={project.id} className="card project-card">
                  <button
                    type="button"
                    className="project-open"
                    onClick={() => onOpenProject(project)}
                  >
                    <span className="project-name">{project.name}</span>
                    {project.description && (
                      <span className="project-description">{project.description}</span>
                    )}
                    <span className="project-meta">
                      {project.task_count !== undefined
                        ? `${project.task_count} ${project.task_count === 1 ? 'task' : 'tasks'}`
                        : `Created ${new Date(project.created_at).toLocaleDateString()}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="button-danger-small"
                    onClick={() => void handleDelete(project)}
                    disabled={deletingId === project.id}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
