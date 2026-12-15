
import type {
  RecapProject,
  ProjectHistoryItem,
  CreateProjectInput,
  UpdateProjectInput
} from '../types/project';

// Always use the same-origin Cloudflare Pages /api proxy.\nconst API_URL = '';

interface ApiResponse<T> {
  success?: boolean;
  message?: string;
  error?: string;
  data?: T;
  project?: RecapProject;
  projects?: RecapProject[];
  history?: ProjectHistoryItem[];
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  // Empty VITE_API_URL intentionally uses the same-origin Cloudflare Pages /api proxy.
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.error ||
      result?.message ||
      `API Error: ${response.status}`
    );
  }

  return result as T;
}

function getProject(
  result: ApiResponse<RecapProject> | RecapProject
): RecapProject {
  const response = result as ApiResponse<RecapProject>;

  if (response.project) return response.project;
  if (response.data) return response.data;

  return result as RecapProject;
}

function getProjects(
  result: ApiResponse<RecapProject[]> | RecapProject[]
): RecapProject[] {
  if (Array.isArray(result)) return result;

  const response = result as ApiResponse<RecapProject[]>;

  return response.projects || response.data || [];
}

function getHistoryItems(
  result: ApiResponse<ProjectHistoryItem[]> | ProjectHistoryItem[]
): ProjectHistoryItem[] {
  if (Array.isArray(result)) return result;

  const response = result as ApiResponse<ProjectHistoryItem[]>;

  return response.history || response.data || [];
}

export const projectService = {
  async getAll(): Promise<RecapProject[]> {
    const result = await apiRequest<
      ApiResponse<RecapProject[]> | RecapProject[]
    >('/api/projects');

    return getProjects(result);
  },

  async getById(id: string): Promise<RecapProject> {
    const result = await apiRequest<
      ApiResponse<RecapProject> | RecapProject
    >(`/api/projects/${encodeURIComponent(id)}`);

    return getProject(result);
  },

  async create(
    input: CreateProjectInput
  ): Promise<RecapProject> {
    const result = await apiRequest<
      ApiResponse<RecapProject> | RecapProject
    >('/api/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name,
        description: input.description || ''
      })
    });

    return getProject(result);
  },

  async update(
    id: string,
    input: UpdateProjectInput
  ): Promise<RecapProject> {
    const result = await apiRequest<
      ApiResponse<RecapProject> | RecapProject
    >(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input)
    });

    return getProject(result);
  },

  async delete(id: string): Promise<void> {
    await apiRequest<unknown>(
      `/api/projects/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  async saveVideo(
    projectId: string,
    video: {
      name: string;
      size: number;
      type: string;
      duration?: number;
    }
  ): Promise<RecapProject> {
    const result = await apiRequest<
      ApiResponse<RecapProject> | RecapProject
    >(
      `/api/projects/${encodeURIComponent(projectId)}/video`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: video.name,
          size: video.size,
          type: video.type,
          duration: video.duration
        })
      }
    );

    return getProject(result);
  },

  async getHistory(): Promise<ProjectHistoryItem[]> {
    const result = await apiRequest<
      ApiResponse<ProjectHistoryItem[]> | ProjectHistoryItem[]
    >('/api/history');

    return getHistoryItems(result);
  },

  async clearHistory(): Promise<void> {
    await apiRequest<unknown>('/api/history', {
      method: 'DELETE'
    });
  }
};
