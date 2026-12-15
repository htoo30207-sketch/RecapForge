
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

interface AIFrame {
  mimeType: string;
  data: string;
}

interface AIScene {
  id: string;
  start: number;
  end: number;
  frames: AIFrame[];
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

// AI connection status
app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    success: true,
    provider: 'Google Gemini',
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  });
});

// AI Script Generation with retry
app.post(
  '/api/ai/generate-script',
  async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      res.status(503).json({
        success: false,
        error: 'Gemini API Key ကို Backend မှာ မတွေ့ပါ။'
      });
      return;
    }

    const body = req.body || {};
    const scenes = body.scenes;
    const scriptStyle = String(
      body.scriptStyle || 'Direct Narration'
    );
    const voiceTone = String(body.voiceTone || 'Natural');

    if (!Array.isArray(scenes) || scenes.length === 0) {
      res.status(400).json({
        success: false,
        error: 'AI အတွက် Scene များ လိုအပ်ပါတယ်။'
      });
      return;
    }

    if (scenes.length > 8) {
      res.status(400).json({
        success: false,
        error: 'တစ်ကြိမ်လျှင် Scene ၈ ခုအထိသာ ပို့နိုင်ပါတယ်။'
      });
      return;
    }

    const validScenes = scenes.every((scene: AIScene) =>
      scene &&
      typeof scene.id === 'string' &&
      Number.isFinite(scene.start) &&
      Number.isFinite(scene.end) &&
      scene.end > scene.start &&
      Array.isArray(scene.frames) &&
      scene.frames.length >= 1 &&
      scene.frames.length <= 3 &&
      scene.frames.every((frame: AIFrame) =>
        frame &&
        frame.mimeType === 'image/jpeg' &&
        typeof frame.data === 'string' &&
        frame.data.length > 0 &&
        frame.data.length <= 1500000
      )
    );

    if (!validScenes) {
      res.status(400).json({
        success: false,
        error: 'Scene ပုံရိပ် Data မမှန်ကန်ပါ။'
      });
      return;
    }

    const model =
      process.env.GEMINI_MODEL ||
      'gemini-3.5-flash-lite';

    const parts: Array<Record<string, unknown>> = [];

    parts.push({
      text: [
        'You are a professional Myanmar movie recap script writer.',
        'Analyze the supplied movie frames carefully.',
        'Write narration only from visible evidence in the frames.',
        'Never invent character names, relationships, dialogue, motives,',
        'events, or actions that cannot be confirmed from the images.',
        'If the images do not provide enough evidence, write a short',
        'conservative visual description instead of guessing.',
        '',
        'Write natural spoken Myanmar Burmese for voice narration.',
        'Use Myanmar script only. Do not use English letters or ASCII digits.',
        'Do not add speaker labels, headings, quotation marks, or emojis.',
        'Avoid stiff formal Burmese and repetitive sentence patterns.',
        '',
        `Script style: ${scriptStyle}`,
        `Voice tone: ${voiceTone}`,
        '',
        'Each scene is identified by its scene ID and timestamps.',
        'The frames for each scene are provided immediately after its label.',
        'Return valid JSON only in this exact structure:',
        '{"scripts":[{"sceneId":"scene-id","text":"Myanmar narration"}]}',
        'Include exactly one result for every supplied scene ID.',
        'Do not combine different scenes.'
      ].join('\n')
    });

    for (const scene of scenes as AIScene[]) {
      parts.push({
        text: [
          `SCENE ID: ${scene.id}`,
          `START: ${scene.start} seconds`,
          `END: ${scene.end} seconds`,
          `FRAME COUNT: ${scene.frames.length}`
        ].join('\n')
      });

      for (const frame of scene.frames) {
        parts.push({
          inlineData: {
            mimeType: frame.mimeType,
            data: frame.data
          }
        });
      }
    }

    const requestBody = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts
        }
      ],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json'
      }
    });

    let response: globalThis.Response | null = null;
    let result: {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
      error?: {
        message?: string;
        status?: string;
      };
    } | null = null;

    const delays = [2000, 4000, 8000, 12000];

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        console.log(
          `Gemini request attempt ${attempt + 1}/5, model: ${model}`
        );

        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: requestBody,
            signal: AbortSignal.timeout(60000)
          }
        );

        const responseText = await response.text();

        try {
          result = JSON.parse(responseText);
        } catch {
          result = null;
        }

        if (response.ok) {
          break;
        }

        const status = response.status;
        const message =
          result?.error?.message || responseText.slice(0, 500);

        console.error(
          'Gemini API error:',
          status,
          result?.error?.status,
          message
        );

        if (status === 429) {
          res.status(429).json({
            success: false,
            error: 'Gemini API Quota ပြည့်နေပါတယ်။ Quota ပြန်ရမှ ထပ်စမ်းပါ။'
          });
          return;
        }

        if (status === 403) {
          res.status(403).json({
            success: false,
            error: 'Gemini API အသုံးပြုခွင့် မရပါ။ API Key နှင့် Project Access ကို စစ်ဆေးပါ။'
          });
          return;
        }

        const retryable = [500, 502, 503, 504].includes(status);

        if (!retryable || attempt === 4) {
          res.status(retryable ? 503 : 502).json({
            success: false,
            error: `Gemini API Error (${status}): ${message.slice(0, 300)}`
          });
          return;
        }
      } catch (error) {
        console.error(
          `Gemini network error, attempt ${attempt + 1}/5:`,
          error
        );

        if (attempt === 4) {
          res.status(503).json({
            success: false,
            error: 'Gemini Server ကို ဆက်သွယ်မရပါ။ ခဏနားပြီး ပြန်စမ်းပါ။'
          });
          return;
        }
      }

      const delay = delays[attempt];

      console.log(`Retrying Gemini request in ${delay}ms`);

      await new Promise((resolve) =>
        setTimeout(resolve, delay)
      );
    }

    if (!response?.ok || !result) {
      res.status(503).json({
        success: false,
        error: 'Gemini AI မှ တုံ့ပြန်မှု မရရှိပါ။'
      });
      return;
    }

    try {
      const generatedText =
        result.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || '')
          .join('')
          .trim();

      if (!generatedText) {
        res.status(502).json({
          success: false,
          error: 'Gemini AI မှာ ဇာတ်ညွှန်း မရရှိပါ။'
        });
        return;
      }

      const parsed = JSON.parse(generatedText) as {
        scripts?: Array<{
          sceneId: string;
          text: string;
        }>;
      };

      if (!Array.isArray(parsed.scripts)) {
        throw new Error('Invalid Gemini script response');
      }

      const expectedIds = new Set(
        (scenes as AIScene[]).map((scene) => scene.id)
      );

      const returnedIds = new Set<string>();

      const scripts = parsed.scripts.filter((item) => {
        if (
          !item ||
          typeof item.sceneId !== 'string' ||
          typeof item.text !== 'string' ||
          !item.text.trim() ||
          !expectedIds.has(item.sceneId) ||
          returnedIds.has(item.sceneId)
        ) {
          return false;
        }

        returnedIds.add(item.sceneId);
        return true;
      });

      if (scripts.length !== scenes.length) {
        res.status(502).json({
          success: false,
          error: 'Gemini မှ Scene အားလုံးအတွက် ဇာတ်ညွှန်း မပြည့်စုံပါ။ ပြန်စမ်းပါ။'
        });
        return;
      }

      res.json({
        success: true,
        model,
        scripts
      });
    } catch (error) {
      console.error('Gemini response parsing failed:', error);

      res.status(502).json({
        success: false,
        error: 'Gemini မှ ပြန်လာသော ဇာတ်ညွှန်း Data ကို ဖတ်မရပါ။'
      });
    }
  }
);

// API information
app.get('/api', (_req: Request, res: Response) => {
  res.json({
    success: true,
    name: 'RecapForge API',
    version: '2.1.0',
    endpoints: [
      'GET /api/health',
      'GET /api/ai/status',
      'POST /api/ai/generate-script',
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
