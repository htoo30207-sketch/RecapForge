
export type ProjectStatus =
  | 'draft'
  | 'processing'
  | 'completed'
  | 'failed';

export interface RecapProject {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  videoName?: string;
  videoSize?: number;
  videoDuration?: number;
  videoType?: string;
  thumbnail?: string;
}

export interface ProjectHistoryItem {
  id: string;
  projectId: string;
  projectName: string;
  action: string;
  createdAt: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
}
