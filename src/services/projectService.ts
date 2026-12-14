import type {
  RecapProject,
  ProjectHistoryItem,
  CreateProjectInput,
  UpdateProjectInput
} from '../types/project';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

if (!API_URL) {
  console.error('VITE_API_URL is not configured.');
}

interface ApiResponse<T> {
  success?: boolean;
  message?: string;
  data?: T;
  project?: RecapProject;
  projects?: RecapProject[];
  history?: ProjectHistoryItem[];
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  if (!API_URL) {
    throw new Error('Backend API URL မသတ်မှတ်ရသေးပါ။');
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.message || `API Error: ${response.status}`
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
  // Project အားလုံးရယူရန်
  async getAll(): Promise<RecapProject[]> {
    const result = await apiRequest<
      ApiResponse<RecapProject[]> | RecapProject[]
    >('/api/projects');

    return getProjects(result);
  },

  // Project တစ်ခုရယူရန်
  async getById(id: string): Promise<RecapProject> {
    const result = await apiRequest<
      ApiResponse<RecapProject> | RecapProject
    >(`/api/projects/${encodeURIComponent(id)}`);

    return getProject(result);
  },

  // Project အသစ်ဖန်တီးရန်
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

  // Project ပြင်ဆင်ရန်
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

  // Project ဖျက်ရန်
  async delete(id: string): Promise<void> {
    await apiRequest<unknown>(
      `/api/projects/${encodeURIComponent(id)}`,
      {
        method: 'DELETE'
      }
    );
  },

  // Video အချက်အလက် Backend သို့သိမ်းရန်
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
          videoName: video.name,
          videoSize: video.size,
          videoType: video.type,
          videoDuration: video.duration
        })
      }
    );

    return getProject(result);
  },

  // Project History ရယူရန်
  async getHistory(): Promise<ProjectHistoryItem[]> {
    const result = await apiRequest<
      ApiResponse<ProjectHistoryItem[]> | ProjectHistoryItem[]
    >('/api/history');

    return getHistoryItems(result);
  },

  // History အားလုံးဖျက်ရန်
  async clearHistory(): Promise<void> {
    await apiRequest<unknown>('/api/history', {
      method: 'DELETE'
    });
  }
};
