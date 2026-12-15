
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

interface GeminiResult {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
    finishReason?: string;
  }>;
  error?: {
    message?: string;
    status?: string;
  };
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

function normalizeSceneId(value: string): string {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function extractJson(text: string): unknown {
  let cleaned = text.trim();

  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstObject = cleaned.indexOf('{');
    const lastObject = cleaned.lastIndexOf('}');

    if (firstObject !== -1 && lastObject > firstObject) {
      const jsonPart = cleaned.slice(firstObject, lastObject + 1);
      return JSON.parse(jsonPart);
    }

    const firstArray = cleaned.indexOf('[');
    const lastArray = cleaned.lastIndexOf(']');

    if (firstArray !== -1 && lastArray > firstArray) {
      const jsonPart = cleaned.slice(firstArray, lastArray + 1);
      return JSON.parse(jsonPart);
    }

    throw new Error('Gemini did not return valid JSON');
  }
}

function getScriptText(item: Record<string, unknown>): string {
  const possibleValues = [
    item.text,
    item.script,
    item.content,
    item.narration,
    item.story
  ];

  for (const value of possibleValues) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

function parseGeminiScripts(
  generatedText: string,
  scenes: AIScene[]
): Array<{ sceneId: string; text: string }> {
  const parsed = extractJson(generatedText) as
    | Record<string, unknown>
    | Array<unknown>;

  let rawScripts: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawScripts = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const object = parsed as Record<string, unknown>;

    if (Array.isArray(object.scripts)) {
      rawScripts = object.scripts;
    } else if (Array.isArray(object.translations)) {
      rawScripts = object.translations;
    } else if (Array.isArray(object.results)) {
      rawScripts = object.results;
    } else if (typeof object.text === 'string') {
      rawScripts = [object];
    }
  }

  const validItems = rawScripts
    .filter((item): item is Record<string, unknown> =>
      Boolean(item) &&
      typeof item === 'object' &&
      !Array.isArray(item)
    )
    .map((item) => ({
      sceneId: String(
        item.sceneId ??
        item.scene_id ??
        item.id ??
        item.scene ??
        ''
      ).trim(),
      text: getScriptText(item)
    }))
    .filter((item) => item.text.length > 0);

  if (validItems.length === 0) {
    throw new Error('Gemini returned no usable script text');
  }

  const expectedIds = scenes.map((scene) => scene.id);
  const result: Array<{ sceneId: string; text: string }> = [];
  const usedIds = new Set<string>();
  const usedTexts = new Set<string>();

  // Match IDs exactly or after normalizing their format.
  for (const expectedId of expectedIds) {
    const match = validItems.find((item) => {
      if (!item.sceneId) return false;

      return (
        !usedTexts.has(item.text) &&
        (
          item.sceneId === expectedId ||
          normalizeSceneId(item.sceneId) ===
            normalizeSceneId(expectedId)
        )
      );
    });

    if (match && !usedIds.has(expectedId)) {
      result.push({
        sceneId: expectedId,
        text: match.text
      });

      usedIds.add(expectedId);
      usedTexts.add(match.text);
    }
  }

  // For a single-scene request, the only returned script belongs
  // to that scene even if Gemini omitted or changed its scene ID.
  if (scenes.length === 1 && result.length === 0) {
    const item = validItems[0];

    return [{
      sceneId: scenes[0].id,
      text: item.text
    }];
  }

  // Match by original order only when IDs cannot be matched and
  // Gemini returned exactly one item per requested scene.
  if (
    result.length !== scenes.length &&
    validItems.length === scenes.length
  ) {
    return scenes.map((scene, index) => ({
      sceneId: scene.id,
      text: validItems[index].text
    }));
  }

  if (result.length !== scenes.length) {
    throw new Error(
      `Incomplete scripts: expected ${scenes.length}, received ${result.length}`
    );
  }

  return result;
}

// Script style instructions
const styleInstructions: Record<string, string> = {
  'Direct Narration': [
    'Use natural, clear, conversational Myanmar Burmese.',
    'Narrate visible events directly and objectively.',
    'Explain what happens without dramatic exaggeration.',
    'Use smooth spoken Burmese suitable for professional movie recap voiceover.',
    'Keep sentences concise, connected, and easy to understand.',
    'Do not use storytelling-style suspense or unnecessary emotional language.',
    'Do not repeatedly begin sentences with the same words.',
    'Do not add unnecessary phrases just to make the narration longer.'
  ].join('\n'),

  'Storytelling': [
    'Use engaging storytelling with a natural narrative flow.',
    'Build curiosity while staying faithful to the visible evidence.',
    'Use smooth transitions between events.',
    'Do not invent events or exaggerate the plot.'
  ].join('\n'),

  'Cinematic': [
    'Use cinematic narration with carefully paced descriptions.',
    'Emphasize visual atmosphere only when supported by the frames.',
    'Use polished and immersive language.',
    'Do not invent details or actions.'
  ].join('\n'),

  'Suspense': [
    'Create suspense through sentence pacing and careful wording.',
    'Build curiosity using only confirmed visual information.',
    'Do not reveal or invent events that are not visible.'
  ].join('\n'),

  'Emotional': [
    'Use emotionally expressive but natural Myanmar narration.',
    'Only describe emotions clearly supported by visible actions.',
    'Avoid exaggerated or invented feelings.'
  ].join('\n'),

  'Action': [
    'Use energetic, concise narration for visible action.',
    'Describe the sequence clearly and naturally.',
    'Do not invent movements or events.'
  ].join('\n'),

  'Comedy': [
    'Use light, natural humor when supported by the scene.',
    'Keep the narration entertaining without changing the actual plot.',
    'Do not invent jokes, dialogue, or funny events.'
  ].join('\n'),

  'Professional Recap': [
    'Use polished, informative movie recap narration.',
    'Prioritize plot clarity, accuracy, and smooth transitions.',
    'Avoid unnecessary descriptions and repetitive wording.'
  ].join('\n'),

  'TikTok Viral Style': [
    'Use engaging, concise narration with a lively pace.',
    'Keep the audience interested while preserving story accuracy.',
    'Do not use misleading hooks or invented events.'
  ].join('\n')
};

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

// AI Script Generation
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

    const requestedStyle = String(
      body.scriptStyle || 'Direct Narration'
    );

    const scriptStyle = styleInstructions[requestedStyle]
      ? requestedStyle
      : 'Direct Narration';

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

    const selectedStyleInstructions =
      styleInstructions[scriptStyle];

    const parts: Array<Record<string, unknown>> = [];

    parts.push({
      text: [
        'You are a professional Myanmar movie recap script writer.',
        'Your task is to write accurate Myanmar Burmese narration for the supplied movie scenes.',
        '',
        'IMPORTANT: ACCURACY RULES',
        '1. Carefully inspect every supplied frame.',
        '2. Narrate only actions and details supported by the supplied frames.',
        '3. Never invent character names, relationships, dialogue, motives, or events.',
        '4. Never guess what happened between scenes.',
        '5. If evidence is insufficient, describe only what can actually be seen.',
        '6. Do not repeat the same information unnecessarily.',
        '7. Do not create a continuation that is not supported by the frames.',
        '8. Do not pretend that an unclear object or person has a confirmed identity.',
        '',
        'IMPORTANT: MYANMAR LANGUAGE RULES',
        '1. Write natural spoken Myanmar Burmese.',
        '2. Use Myanmar Unicode script only.',
        '3. Do not use English letters or ASCII digits.',
        '4. Do not produce broken, corrupted, or mixed-script Burmese.',
        '5. Use natural Myanmar sentence structure.',
        '6. Avoid stiff formal writing and unnatural translated expressions.',
        '7. Avoid repetitive sentence openings and endings.',
        '8. Do not add speaker labels, headings, explanations, or emojis.',
        '9. Do not use quotation marks around narration.',
        '10. Write narration that sounds natural when read aloud.',
        '11. Do not add filler words just to increase narration length.',
        '',
        'SCRIPT STYLE:',
        scriptStyle,
        selectedStyleInstructions,
        '',
        'VOICE TONE:',
        voiceTone,
        'Voice tone controls vocal emotion only.',
        'Voice tone must not change the selected script style.',
        '',
        'SCENE RULES:',
        '1. Each scene is identified by its scene ID and timestamps.',
        '2. The frames for each scene are provided immediately after its label.',
        '3. Keep every scene separate.',
        '4. Do not merge two scenes into one narration.',
        '5. Do not change the scene order.',
        '6. Produce one narration for each supplied scene.',
        '',
        'OUTPUT RULES:',
        '1. Return valid JSON only.',
        '2. Do not use Markdown code fences.',
        '3. Include exactly one script for every supplied scene.',
        '4. Copy every scene ID exactly as supplied.',
        '5. Do not omit a scene.',
        '6. Do not add extra scenes.',
        '7. The text field must contain narration only.',
        '8. Do not return explanations or extra fields.',
        '',
        'Use this exact JSON structure:',
        '{"scripts":[{"sceneId":"EXACT_SCENE_ID","text":"Myanmar narration"}]}'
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
        responseMimeType: 'application/json',
        maxOutputTokens: 4096
      }
    });

    let response: globalThis.Response | null = null;
    let result: GeminiResult | null = null;

    const delays = [2000, 4000, 8000, 12000];

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        console.log(
          `Gemini request attempt ${attempt + 1}/5, model: ${model}, style: ${scriptStyle}`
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
          result = JSON.parse(responseText) as GeminiResult;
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
      const candidate = result.candidates?.[0];

      const generatedText =
        candidate?.content?.parts
          ?.map((part) => part.text || '')
          .join('')
          .trim() || '';

      if (!generatedText) {
        console.error(
          'Gemini returned empty content. Finish reason:',
          candidate?.finishReason
        );

        res.status(502).json({
          success: false,
          error: 'Gemini AI မှာ ဇာတ်ညွှန်း မရရှိပါ။ ထပ်မံစမ်းကြည့်ပါ။'
        });
        return;
      }

      const scripts = parseGeminiScripts(
        generatedText,
        scenes as AIScene[]
      );

      console.log(
        `Gemini generated ${scripts.length}/${scenes.length} scripts successfully using ${scriptStyle}`
      );

      res.json({
        success: true,
        model,
        scriptStyle,
        voiceTone,
        scripts
      });
    } catch (error) {
      console.error(
        'Gemini response parsing failed:',
        error
      );

      const message =
        error instanceof Error
          ? error.message
          : 'Unknown parsing error';

      res.status(502).json({
        success: false,
        error: `Gemini ဇာတ်ညွှန်း Data ကို ဖတ်မရပါ။ ${message}`
      });
    }
  }
);

// API information
app.get('/api', (_req: Request, res: Response) => {
  res.json({
    success: true,
    name: 'RecapForge API',
    version: '2.2.0',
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


