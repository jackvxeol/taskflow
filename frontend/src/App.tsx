import { useEffect, useState } from 'react';
import { api, clearToken, getToken, UnauthorizedError } from './api';
import type { Project, User } from './types';
import AuthPage from './components/AuthPage';
import ProjectsPage from './components/ProjectsPage';
import BoardPage from './components/BoardPage';

type View = { kind: 'projects' } | { kind: 'board'; project: Project };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>({ kind: 'projects' });
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .me()
      .then((currentUser) => setUser(currentUser))
      .catch((err: unknown) => {
        if (err instanceof UnauthorizedError) {
          setUser(null);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  function handleLogout() {
    clearToken();
    setUser(null);
    setView({ kind: 'projects' });
  }

  if (booting) {
    return <p className="muted boot-message">Loading Taskflow...</p>;
  }

  if (!user) {
    return <AuthPage onAuthenticated={setUser} />;
  }

  if (view.kind === 'board') {
    return (
      <BoardPage
        project={view.project}
        onBack={() => setView({ kind: 'projects' })}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <ProjectsPage
      user={user}
      onOpenProject={(project) => setView({ kind: 'board', project })}
      onLogout={handleLogout}
    />
  );
}
