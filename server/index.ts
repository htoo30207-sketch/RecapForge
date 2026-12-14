
import express from 'express';
import cors from 'cors';

const app = express();

const PORT = Number(process.env.PORT) || 4000;

app.use(cors({
  origin: process.env.FRONTEND_URL || true
}));

app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    app: 'RecapForge',
    message: 'Backend server is running',
    timestamp: new Date().toISOString()
  });
});

// API information
app.get('/api', (_req, res) => {
  res.json({
    success: true,
    name: 'RecapForge API',
    version: '1.0.0',
    endpoints: [
      '/api/health',
      '/api/projects'
    ]
  });
});

// Temporary in-memory project storage
interface Project {
  id: string;
  name: string;
  description: string;
  status: 'draft' | 'processing' | 'completed' | 'failed';
  createdAt: string;
}

const projects: Project[] = [];

// Get all projects
app.get('/api/projects', (_req, res) => {
  res.json({
    success: true,
    projects
  });
});

// Create project
app.post('/api/projects', (req, res) => {
  const name = String(req.body?.name || '').trim();

  if (!name) {
    res.status(400).json({
      success: false,
      error: 'Project name is required'
    });
    return;
  }

  const project: Project = {
    id: crypto.randomUUID(),
    name,
    description: String(req.body?.description || ''),
    status: 'draft',
    createdAt: new Date().toISOString()
  };

  projects.push(project);

  res.status(201).json({
    success: true,
    project
  });
});

// Not found
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'API endpoint not found'
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`RecapForge API running on port ${PORT}`);
});
