
import type {
  RecapProject,
  ProjectHistoryItem,
  CreateProjectInput,
  UpdateProjectInput
} from '../types/project';

const PROJECTS_KEY = 'recapforge_projects';
const HISTORY_KEY = 'recapforge_project_history';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function addHistory(
  projectId: string,
  projectName: string,
  action: string
): void {
  const history = readStorage<ProjectHistoryItem[]>(HISTORY_KEY, []);

  history.unshift({
    id: createId(),
    projectId,
    projectName,
    action,
    createdAt: new Date().toISOString()
  });

  saveStorage(HISTORY_KEY, history.slice(0, 200));
}

export const projectService = {
  getAll(): RecapProject[] {
    return readStorage<RecapProject[]>(PROJECTS_KEY, []);
  },

  getById(id: string): RecapProject | undefined {
    return this.getAll().find((project) => project.id === id);
  },

  create(input: CreateProjectInput): RecapProject {
    const now = new Date().toISOString();

    const project: RecapProject = {
      id: createId(),
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      status: 'draft',
      createdAt: now,
      updatedAt: now
    };

    const projects = this.getAll();
    projects.unshift(project);
    saveStorage(PROJECTS_KEY, projects);

    addHistory(project.id, project.name, 'Project created');

    return project;
  },

  update(id: string, input: UpdateProjectInput): RecapProject {
    const projects = this.getAll();
    const index = projects.findIndex((project) => project.id === id);

    if (index === -1) {
      throw new Error('Project not found');
    }

    const oldProject = projects[index];

    const updated: RecapProject = {
      ...oldProject,
      ...input,
      name: input.name?.trim() || oldProject.name,
      description: input.description?.trim() ?? oldProject.description,
      updatedAt: new Date().toISOString()
    };

    projects[index] = updated;
    saveStorage(PROJECTS_KEY, projects);

    addHistory(id, updated.name, 'Project updated');

    return updated;
  },

  delete(id: string): void {
    const projects = this.getAll();
    const project = projects.find((item) => item.id === id);

    if (!project) {
      throw new Error('Project not found');
    }

    saveStorage(
      PROJECTS_KEY,
      projects.filter((item) => item.id !== id)
    );

    addHistory(id, project.name, 'Project deleted');
  },

  saveVideo(
    id: string,
    video: {
      name: string;
      size: number;
      type: string;
      duration?: number;
    }
  ): RecapProject {
    const projects = this.getAll();
    const index = projects.findIndex((project) => project.id === id);

    if (index === -1) {
      throw new Error('Project not found');
    }

    const updated: RecapProject = {
      ...projects[index],
      videoName: video.name,
      videoSize: video.size,
      videoType: video.type,
      videoDuration: video.duration,
      updatedAt: new Date().toISOString()
    };

    projects[index] = updated;
    saveStorage(PROJECTS_KEY, projects);

    addHistory(id, updated.name, `Video imported: ${video.name}`);

    return updated;
  },

  getHistory(): ProjectHistoryItem[] {
    return readStorage<ProjectHistoryItem[]>(HISTORY_KEY, []);
  },

  clearHistory(): void {
    saveStorage(HISTORY_KEY, []);
  }
};
