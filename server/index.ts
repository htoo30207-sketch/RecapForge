
import express, { Request, Response } from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors({
  origin: process.env.FRONTEND_URL || true
}));

app.use(express.json({ limit: '10mb' }));

// Types
type ProjectStatus =
  | 'draft'
  | 'processing'
  | 'completed'
  | 'failed';

interface Project {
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

interface ProjectHistoryItem {
  id: string;
  projectId: string;
  projectName: string;
  action: string;
  createdAt: string;
}

// Temporary in-memory storage
const projects: Project[] = [];
const history: ProjectHistoryItem[] = [];

// Helpers
function addHistory(
  projectId: string,
  projectName: string,
  action: string
): void {
  history.unshift({
    id: randomUUID(),
    projectId,
    projectName,
    action,
    createdAt: new Date().toISOString()
  });

  if (history.length > 200) {
    history.length = 200;
  }
}

function findProject(id: string): Project | undefined {
  return projects.find((project) => project.id === id);
}

function validStatus(value: unknown): value is ProjectStatus {
  return (
    value === 'draft' ||
    value === 'processing' ||
    value === 'completed' ||
    value === 'failed'
  );
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    app: 'RecapForge',
    message: 'Backend server is running',
    timestamp: new Date().toISOString()
  });
});

// API information
app.get('/api', (_req: Request, res: Response) => {
  res.json({
    success: true,
    name: 'RecapForge API',
    version: '2.0.0',
    endpoints: [
      'GET /api/health',
      'GET /api/projects',
      'GET /api/projects/:id',
      'POST /api/projects',
      'PUT /api/projects/:id',
      'DELETE /api/projects/:id',
      'POST /api/projects/:id/video',
      'GET /api/history',
      'DELETE /api/history'
    ]
  });
});

// GET all projects
app.get('/api/projects', (_req: Request, res: Response) => {
  res.json({
    success: true,
    projects
  });
});

// GET one project
app.get('/api/projects/:id', (req: Request, res: Response) => {
  const project = findProject(req.params.id);

  if (!project) {
    res.status(404).json({
      success: false,
      error: 'Project not found'
    });
    return;
  }

  res.json({
    success: true,
    project
  });
});

// CREATE project
app.post('/api/projects', (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();

  if (!name) {
    res.status(400).json({
      success: false,
      error: 'Project name is required'
    });
    return;
  }

  const now = new Date().toISOString();

  const project: Project = {
    id: randomUUID(),
    name,
    description,
    status: 'draft',
    createdAt: now,
    updatedAt: now
  };

  projects.unshift(project);

  addHistory(
    project.id,
    project.name,
    'Project created'
  );

  res.status(201).json({
    success: true,
    project
  });
});

// UPDATE project
app.put('/api/projects/:id', (req: Request, res: Response) => {
  const project = findProject(req.params.id);

  if (!project) {
    res.status(404).json({
      success: false,
      error: 'Project not found'
    });
    return;
  }

  const body = req.body || {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();

    if (!name) {
      res.status(400).json({
        success: false,
        error: 'Project name cannot be empty'
      });
      return;
    }

    project.name = name;
  }

  if (body.description !== undefined) {
    project.description = String(body.description).trim();
  }

  if (body.status !== undefined) {
    if (!validStatus(body.status)) {
      res.status(400).json({
        success: false,
        error: 'Invalid project status'
      });
      return;
    }

    project.status = body.status;
  }

  if (body.thumbnail !== undefined) {
    project.thumbnail = String(body.thumbnail);
  }

  project.updatedAt = new Date().toISOString();

  addHistory(
    project.id,
    project.name,
    'Project updated'
  );

  res.json({
    success: true,
    project
  });
});

// SAVE video metadata
app.post('/api/projects/:id/video', (req: Request, res: Response) => {
  const project = findProject(req.params.id);

  if (!project) {
    res.status(404).json({
      success: false,
      error: 'Project not found'
    });
    return;
  }

  const name = String(req.body?.name || '').trim();
  const size = Number(req.body?.size);
  const type = String(req.body?.type || '');
  const duration = Number(req.body?.duration);

  if (!name || !Number.isFinite(size) || size <= 0) {
    res.status(400).json({
      success: false,
      error: 'Valid video name and size are required'
    });
    return;
  }

  project.videoName = name;
  project.videoSize = size;
  project.videoType = type;

  if (Number.isFinite(duration) && duration > 0) {
    project.videoDuration = duration;
  }

  project.updatedAt = new Date().toISOString();

  addHistory(
    project.id,
    project.name,
    `Video imported: ${name}`
  );

  res.json({
    success: true,
    project
  });
});

// DELETE project
app.delete('/api/projects/:id', (req: Request, res: Response) => {
  const index = projects.findIndex(
    (project) => project.id === req.params.id
  );

  if (index === -1) {
    res.status(404).json({
      success: false,
      error: 'Project not found'
    });
    return;
  }

  const [project] = projects.splice(index, 1);

  addHistory(
    project.id,
    project.name,
    'Project deleted'
  );

  res.json({
    success: true,
    message: 'Project deleted successfully'
  });
});

// GET project history
app.get('/api/history', (_req: Request, res: Response) => {
  res.json({
    success: true,
    history
  });
});

// CLEAR project history
app.delete('/api/history', (_req: Request, res: Response) => {
  history.length = 0;

  res.json({
    success: true,
    message: 'Project history cleared'
  });
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API endpoint not found'
  });
});

// Error handler
app.use((
  error: Error,
  _req: Request,
  res: Response,
  _next: express.NextFunction
) => {
  console.error('API Error:', error);

  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`RecapForge API running on port ${PORT}`);
});
