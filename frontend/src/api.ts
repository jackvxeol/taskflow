import type {
  AuthResponse,
  Project,
  ProjectCreate,
  ProjectUpdate,
  Task,
  TaskCreate,
  TaskUpdate,
  User,
} from './types';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
export const TOKEN_KEY = 'taskflow_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Your session has expired. Please log in again.');
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.auth !== false) {
    const token = getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401) {
    clearToken();
    throw new UnauthorizedError();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const message =
      data !== null && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const api = {
  async health(): Promise<{ status: string }> {
    return request<{ status: string }>('/health', { auth: false });
  },

  async register(username: string, email: string, password: string): Promise<User> {
    return request<User>('/api/auth/register', {
      method: 'POST',
      auth: false,
      body: { username, email, password },
    });
  },

  async login(username: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      auth: false,
      body: { username, password },
    });
  },

  async me(): Promise<User> {
    return request<User>('/api/auth/me');
  },

  async listProjects(): Promise<Project[]> {
    return request<Project[]>('/api/projects');
  },

  async createProject(payload: ProjectCreate): Promise<Project> {
    return request<Project>('/api/projects', { method: 'POST', body: payload });
  },

  async getProject(id: number): Promise<Project> {
    return request<Project>(`/api/projects/${id}`);
  },

  async updateProject(id: number, payload: ProjectUpdate): Promise<Project> {
    return request<Project>(`/api/projects/${id}`, { method: 'PUT', body: payload });
  },

  async deleteProject(id: number): Promise<void> {
    return request<void>(`/api/projects/${id}`, { method: 'DELETE' });
  },

  async listTasks(
    projectId: number,
    filters: {
      status?: string;
      priority?: string;
      search?: string;
      due_before?: string;
      due_after?: string;
    } = {},
  ): Promise<Task[]> {
    const query = buildQuery(filters);
    return request<Task[]>(`/api/projects/${projectId}/tasks${query}`);
  },

  async createTask(projectId: number, payload: TaskCreate): Promise<Task> {
    return request<Task>(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      body: payload,
    });
  },

  async getTask(taskId: number): Promise<Task> {
    return request<Task>(`/api/tasks/${taskId}`);
  },

  async updateTask(taskId: number, payload: TaskUpdate): Promise<Task> {
    return request<Task>(`/api/tasks/${taskId}`, { method: 'PUT', body: payload });
  },

  async deleteTask(taskId: number): Promise<void> {
    return request<void>(`/api/tasks/${taskId}`, { method: 'DELETE' });
  },
};
