
import express, { Request, Response } from 'express';
import { EdgeTTS } from 'node-edge-tts';
import cors from 'cors';
import { createHmac, createSign, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  createWriteStream,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync
} from 'node:fs';
import { unlink, stat, writeFile, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const app = express();
const PORT = Number(process.env.PORT) || 4000;
app.set('trust proxy', 1);

const MAX_VIDEO_SIZE = 2 * 1024 * 1024 * 1024;
const MEDIA_FONT_HOME = join(tmpdir(), 'recapforge-font-home');
const MEDIA_FONT_DIR = join(MEDIA_FONT_HOME, '.local', 'share', 'fonts');
const MEDIA_FONT_PATH = join(MEDIA_FONT_DIR, 'NotoSansMyanmar-Regular.ttf');
const MEDIA_FONT_URL = 'https://notofonts.github.io/myanmar/fonts/NotoSansMyanmar/hinted/ttf/NotoSansMyanmar-Regular.ttf';
let mediaSmokeResult: { success: boolean; duration?: number; error?: string } = { success: false, error: 'not-run' };
const GEMINI_BASE =
  'https://generativelanguage.googleapis.com/v1beta';

const allowedFrontendOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

function isRecapForgePagesOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' &&
      (parsed.hostname === 'recapforge.pages.dev' ||
       parsed.hostname.endsWith('.recapforge.pages.dev'));
  } catch {
    return false;
  }
}

app.use(cors({
  origin: (origin, callback) => {
    const allowed = !origin ||
      allowedFrontendOrigins.includes(origin.replace(/\/$/, '')) ||
      isRecapForgePagesOrigin(origin) ||
      origin === 'http://localhost:5173' ||
      origin === 'http://127.0.0.1:5173';
    if (!allowed) console.warn('Blocked cross-origin request:', origin);
    callback(null, allowed);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-File-Name', 'X-Export-Duration',
    'X-Export-Resolution', 'X-Export-Format', 'X-Export-Quality', 'X-Export-Platform',
    'X-Subtitle-Token', 'X-Voice-Token', 'X-Music-Token', 'X-Logo-Token',
    'X-Music-Volume', 'X-Logo-Opacity', 'X-Logo-Position', 'X-Effect-Ratio',
    'X-Effect-Brightness', 'X-Effect-Contrast', 'X-Effect-Saturation',
    'X-Effect-Blur', 'X-Effect-Rotation', 'X-Effect-Flip-Horizontal',
    'X-Effect-Flip-Vertical', 'X-Effect-Zoom', 'X-Effect-Position-X',
    'X-Effect-Position-Y', 'X-Effect-Watermark-Enabled',
    'X-Effect-Watermark-Text', 'X-Effect-Watermark-Position',
    'X-Effect-Watermark-Opacity', 'Content-Range'],
  exposedHeaders: ['Content-Disposition', 'Content-Length', 'Content-Type']
}));

app.use(express.json({ limit: '10mb' }));

// ======================================================
// TYPES
// ======================================================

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

type ExtractionStatus =
  | 'uploading'
  | 'processing'
  | 'completed'
  | 'failed';

interface OriginalScriptItem {
  id: string;
  startSeconds: number;
  endSeconds: number;
  sourceType:
    | 'spoken_dialogue'
    | 'subtitle'
    | 'on_screen_text';
  originalText: string;
  verified: true;
}

interface ExtractionJob {
  id: string;
  status: ExtractionStatus;
  fileName: string;
  createdAt: string;
  updatedAt: string;
  progress: number;
  progressStage: string;
  error?: string;
  result?: {
    items: OriginalScriptItem[];
    model: string;
    totalItems: number;
    totalChunks?: number;
    processedChunks?: number;
    videoDurationSeconds?: number;
    completenessCheck?: string;
  };
}

interface GeminiFile {
  name?: string;
  uri?: string;
  mimeType?: string;
  state?: string;
  error?: {
    message?: string;
  };
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    message?: string;
  };
}

interface GeminiRecapScriptInput {
  originalItems: Array<{
    id: string;
    text: string;
    startSeconds?: number;
    endSeconds?: number;
    sourceType?: string;
  }>;
  style: string;
  voiceTone: string;
  hookEnabled: boolean;
  hookDuration: number;
}

interface GeminiRecapScriptResult {
  hookScript: string;
  mainStory: string;
  model: string;
}

// ======================================================
// PERSISTENT PROJECT AND HISTORY STORAGE
// Configure DATA_DIR to a mounted persistent disk in production.
// ======================================================

interface PersistentState {
  projects: Project[];
  history: ProjectHistoryItem[];
}

const dataDirectory = process.env.DATA_DIR || join(process.cwd(), 'data');
const stateFile = join(dataDirectory, 'recapforge-state.json');

function loadPersistentState(): PersistentState {
  try {
    if (!existsSync(stateFile)) return { projects: [], history: [] };
    const parsed = JSON.parse(readFileSync(stateFile, 'utf8')) as Partial<PersistentState>;
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 200) : []
    };
  } catch (error) {
    console.error('Persistent project data could not be loaded:', error);
    throw new Error('Project database ဖတ်မရပါ။ Data file ကို စစ်ဆေးပါ။');
  }
}

function savePersistentState(): void {
  mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = stateFile + '.tmp';
  const payload = JSON.stringify({ projects, history }, null, 2);
  writeFileSync(temporaryFile, payload, { encoding: 'utf8', mode: 0o600 });
  renameSync(temporaryFile, stateFile);
}

const restoredState = loadPersistentState();
const projects: Project[] = restoredState.projects;
const history: ProjectHistoryItem[] = restoredState.history;
const extractionJobs = new Map<string, ExtractionJob>();

// ======================================================
// HELPERS
// ======================================================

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

  // Every project mutation records history, so persist both together.
  savePersistentState();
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
 
// Use 60-second chunks to reduce repeated Gemini upload and processing overhead.
// Keep overlap so dialogue/subtitles crossing a chunk boundary are not lost.
const EXTRACTION_CHUNK_SECONDS = 60;
const EXTRACTION_CHUNK_OVERLAP_SECONDS = 1.5;

async function runMediaCommand(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(
        `${command} failed (${code}): ${stderr.slice(-1200) || 'No diagnostic output'}`
      ));
    });
  });
}

async function getVideoDurationSeconds(filePath: string): Promise<number> {
  const output = await runMediaCommand('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath
  ]);
  const duration = Number(output);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('Video ကြာချိန်ကို ffprobe ဖြင့် မဖတ်နိုင်ပါ။');
  }
  return duration;
}

async function createExtractionChunk(
  sourcePath: string,
  outputPath: string,
  startSeconds: number,
  durationSeconds: number
): Promise<number> {
  await runMediaCommand('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-ss', startSeconds.toFixed(3),
    '-i', sourcePath,
    '-t', durationSeconds.toFixed(3),
    '-map', '0:v:0',
    '-map', '0:a?',
    '-sn', '-dn',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '27',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '96k',
    '-movflags', '+faststart',
    outputPath
  ]);
  const info = await stat(outputPath);
  if (!info.size) throw new Error('Video အပိုင်းဖိုင် အလွတ်ဖြစ်နေပါတယ်။');
  return info.size;
}

function mergeVerifiedOriginalItems(
  items: OriginalScriptItem[]
): OriginalScriptItem[] {
  const sorted = [...items].sort(
    (a, b) => a.startSeconds - b.startSeconds || a.endSeconds - b.endSeconds
  );
  const merged: OriginalScriptItem[] = [];
  for (const item of sorted) {
    const normalized = item.originalText
      .normalize('NFKC')
      .replace(/\s+/gu, '')
      .replace(/[，。！？、,.!?：:；;]/gu, '');
    const duplicateIndex = merged.findIndex((existing) => {
      if (existing.sourceType !== item.sourceType) return false;
      const existingText = existing.originalText
        .normalize('NFKC')
        .replace(/\s+/gu, '')
        .replace(/[，。！？、,.!?：:；;]/gu, '');
      const overlaps = item.startSeconds < existing.endSeconds - 0.05 &&
        existing.startSeconds < item.endSeconds - 0.05;
      return normalized === existingText && overlaps;
    });
    if (duplicateIndex < 0) {
      merged.push(item);
      continue;
    }
    const existing = merged[duplicateIndex];
    // Prefer the line with the stronger timing span while keeping the earliest timestamp.
    if (item.endSeconds - item.startSeconds > existing.endSeconds - existing.startSeconds) {
      merged[duplicateIndex] = {
        ...item,
        startSeconds: Math.min(existing.startSeconds, item.startSeconds),
        endSeconds: Math.max(existing.endSeconds, item.endSeconds)
      };
    }
  }
  return merged.sort((a, b) => a.startSeconds - b.startSeconds);
}


function safeFileName(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120) || 'uploaded-video';
}

function getVideoMimeType(value: string): string | null {
  const allowed = [
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-matroska',
    'video/mpeg',
    'video/avi',
    'video/x-msvideo',
    'video/x-flv',
    'video/x-ms-wmv',
    'video/3gpp'
  ];

  const normalized = value
    .split(';')[0]
    .trim()
    .toLowerCase();

  return allowed.includes(normalized)
    ? normalized
    : null;
}

async function readJsonResponse<T>(
  response: globalThis.Response
): Promise<T> {
  const responseText = await response.text();

  try {
    return JSON.parse(responseText) as T;
  } catch {
    throw new Error(
      `Google API returned invalid JSON: ${responseText.slice(0, 300)}`
    );
  }
}

function extractJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');

    if (first >= 0 && last > first) {
      return JSON.parse(
        cleaned.slice(first, last + 1)
      );
    }

    const arrayStart = cleaned.indexOf('[');
    const arrayEnd = cleaned.lastIndexOf(']');

    if (
      arrayStart >= 0 &&
      arrayEnd > arrayStart
    ) {
      return JSON.parse(
        cleaned.slice(arrayStart, arrayEnd + 1)
      );
    }

    throw new Error(
      'Gemini did not return valid JSON.'
    );
  }
}

// ======================================================
// GEMINI RESPONSE TEXT
// ======================================================

function getGeminiResponseText(
  result: GeminiGenerateResponse
): string {
  const collected: string[] = [];

  for (const candidate of result.candidates || []) {
    for (const part of candidate.content?.parts || []) {
      if (
        typeof part.text === 'string' &&
        part.text.trim()
      ) {
        collected.push(part.text);
      }
    }
  }

  return collected.join('\n').trim();
}

type RecapProvider = 'groq' | 'openrouter' | 'gemini';

// Provider credentials must be a single printable ASCII token. Do not silently
// strip or rewrite credentials: copied bullets, quotes, spaces, or pasted notes
// can otherwise become invalid Fetch header ByteStrings.
function isValidProviderApiKey(value: string | undefined): boolean {
  return typeof value === 'string' &&
    value.length >= 20 &&
    value.length <= 200 &&
    /^[\x21-\x7E]+$/.test(value);
}

async function generateFreeProviderRecapScript(
  input: GeminiRecapScriptInput,
  requestedProvider: string
): Promise<GeminiRecapScriptResult> {
  const sourceText = input.originalItems.map((item, index) => {
    const time = typeof item.startSeconds === 'number' ? '[' + item.startSeconds.toFixed(2) + 's]' : '';
    const source = item.sourceType ? '(' + item.sourceType + ')' : '';
    return (index + 1) + '. ID=' + item.id + ' ' + time + ' ' + source + ' ' + item.text;
  }).join('\n');

  const hookInstruction = input.hookEnabled
    ? 'Create a separate opening hook for approximately ' + input.hookDuration + ' seconds of spoken Burmese narration. Use only verified source facts. Do not reveal the full resolution, copy the first Main Story sentence, or invent facts.'
    : 'Opening Hook is disabled. Return hookScript as an empty string.';

  const prompt = [
    'ROLE: Professional Myanmar movie-recap script writer.',
    'TASK: Turn the supplied verified original source lines into a complete spoken Burmese recap with separate opening hook and main story.',
    'SOURCE FIDELITY RULES:',
    '1. Use only facts explicitly supported by the supplied original script lines.',
    '2. Do not invent or infer characters, relationships, events, dialogue, motives, names, powers, places, or outcomes.',
    '3. Preserve event order and every meaningful story beat. Do not skip content merely to shorten the recap.',
    '4. Do not repeat the same event or sentence in both hook and mainStory.',
    '5. Main Story must narrate the full supplied story content in order and must not repeat the hook.',
    '6. If source text is ambiguous, do not guess. Retain only clearly supported facts.',
    '7. Output natural, fluent, spoken Myanmar Burmese only. No English, Chinese, Korean, speaker labels, markdown, or commentary.',
    '8. Use Script Style for narration structure and Voice Tone only for delivery mood. Never change facts.',
    '9. Main Story must be complete, coherent, and suitable for voice narration.',
    'SCRIPT STYLE: ' + input.style,
    'VOICE TONE: ' + input.voiceTone,
    'HOOK ENABLED: ' + (input.hookEnabled ? 'YES' : 'NO'),
    'HOOK TARGET DURATION: ' + input.hookDuration + ' seconds',
    'OPENING HOOK REQUIREMENT: ' + hookInstruction,
    'MAIN STORY REQUIREMENT: Start from the beginning. Include all important actions, reveals, and transitions in chronological order. Do not compress the whole story into a short summary.',
    'VERIFIED ORIGINAL SCRIPT (the only factual source):',
    sourceText,
    'Return valid JSON only with exactly two string fields: {"hookScript":"...","mainStory":"..."}'
  ].join('\n');

  const providers: Array<{ name: RecapProvider; key: string | undefined; url: string; model: string }> = [];
  const normalized = requestedProvider === 'free-auto' ? 'free-auto' : requestedProvider;
  if (normalized === 'free-auto' || normalized === 'groq') {
    providers.push({
      name: 'groq',
      key: process.env.GROQ_API_KEY,
      url: 'https://api.groq.com/openai/v1/chat/completions',
      model: process.env.GROQ_SCRIPT_MODEL || 'openai/gpt-oss-120b'
    });
  }
  if (normalized === 'free-auto' || normalized === 'openrouter') {
    providers.push({
      name: 'openrouter',
      key: process.env.OPENROUTER_API_KEY,
      url: 'https://openrouter.ai/api/v1/chat/completions',
      model: process.env.OPENROUTER_SCRIPT_MODEL || 'openrouter/free'
    });
  }
  if (normalized === 'gemini') {
    providers.push({
      name: 'gemini',
      key: process.env.GEMINI_API_KEY,
      url: '',
      model: process.env.GEMINI_SCRIPT_MODEL || process.env.GEMINI_VIDEO_MODEL || 'gemini-3.8-flash'
    });
  }

  const configured = providers.filter((provider) => Boolean(provider.key));
  const invalidCredential = configured.find((provider) => !isValidProviderApiKey(provider.key));
  if (invalidCredential) {
    throw new Error(
      invalidCredential.name.toUpperCase() +
      '_API_KEY ပုံစံမမှန်ပါ။ API Key သက်သက်ကိုသာ Render Environment မှာ ပြန်ထည့်ပါ။ Space၊ စာကြောင်းအသစ်၊ Bullet (•) သို့မဟုတ် အခြားစာသား မပါစေရပါ။'
    );
  }
  const available = configured.filter((provider) => isValidProviderApiKey(provider.key));
  if (!available.length) {
    throw new Error(
      normalized === 'free-auto'
        ? 'Free AI API Key မရှိသေးပါ။ Backend မှာ GROQ_API_KEY သို့မဟုတ် OPENROUTER_API_KEY ထည့်ရန်လိုပါတယ်။'
        : normalized === 'groq'
          ? 'GROQ_API_KEY မရှိသေးပါ။ Groq အခမဲ့ API Key ကို Backend မှာ ထည့်ပါ။'
          : normalized === 'openrouter'
            ? 'OPENROUTER_API_KEY မရှိသေးပါ။ OpenRouter Free API Key ကို Backend မှာ ထည့်ပါ။'
            : 'GEMINI_API_KEY မရှိသေးပါ။'
    );
  }

  const failures: string[] = [];
  for (const provider of available) {
    try {
      console.log('Starting recap generation provider=' + provider.name + ' model=' + provider.model);
      let response: globalThis.Response;
      if (provider.name === 'gemini') {
        response = await fetch(GEMINI_BASE + '/models/' + provider.model + ':generateContent', {
          method: 'POST',
          headers: { 'x-goog-api-key': provider.key as string, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: { hookScript: { type: 'STRING' }, mainStory: { type: 'STRING' } },
                required: ['hookScript', 'mainStory']
              },
              maxOutputTokens: 16384,
              temperature: 0.35
            }
          }),
          signal: AbortSignal.timeout(5 * 60 * 1000)
        });
      } else {
        response = await fetch(provider.url, {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + provider.key,
            'Content-Type': 'application/json',
            ...(provider.name === 'openrouter' ? { 'HTTP-Referer': 'https://recapforge.pages.dev', 'X-Title': 'RecapForge' } : {})
          },
          body: JSON.stringify({
            model: provider.model,
            messages: [
              { role: 'system', content: 'You are a professional Burmese movie recap writer. Follow the supplied source-fidelity rules exactly.' },
              { role: 'user', content: prompt }
            ],
            temperature: 0.35,
            max_tokens: 16384,
            response_format: { type: 'json_object' }
          }),
          signal: AbortSignal.timeout(5 * 60 * 1000)
        });
      }

      if (!response.ok) {
        const details = (await response.text()).slice(0, 350);
        failures.push(provider.name + '/' + provider.model + ': HTTP ' + response.status + ' ' + details);
        console.warn('Recap provider failed: ' + failures[failures.length - 1]);
        continue;
      }

      let generatedText = '';
      if (provider.name === 'gemini') {
        const result = await readJsonResponse<GeminiGenerateResponse>(response);
        if (result.error?.message) throw new Error(result.error.message);
        if (result.promptFeedback?.blockReason) throw new Error('Gemini blocked recap generation: ' + result.promptFeedback.blockReason);
        if (result.candidates?.[0]?.finishReason === 'MAX_TOKENS') throw new Error('Output reached token limit; partial story rejected.');
        generatedText = getGeminiResponseText(result);
      } else {
        const result = await readJsonResponse<{
          choices?: Array<{ finish_reason?: string; message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
          error?: { message?: string };
        }>(response);
        if (result.error?.message) throw new Error(result.error.message);
        const choice = result.choices?.[0];
        if (!choice) throw new Error('Provider returned no completion choice.');
        if (choice.finish_reason === 'length') throw new Error('Output reached token limit; partial story rejected.');
        const content = choice.message?.content;
        generatedText = typeof content === 'string'
          ? content
          : Array.isArray(content)
            ? content.map((part) => part.text || '').join('\n')
            : '';
      }

      const parsed = extractJson(generatedText) as Record<string, unknown>;
      const hookScript = typeof parsed?.hookScript === 'string' ? parsed.hookScript.trim() : '';
      const mainStory = typeof parsed?.mainStory === 'string' ? parsed.mainStory.trim() : '';
      if (!mainStory) throw new Error('mainStory was empty; incomplete result rejected.');
      if (input.hookEnabled && !hookScript) throw new Error('hookScript was empty although hook was enabled.');
      console.log('Recap generation completed provider=' + provider.name + ' model=' + provider.model +
        ' outputChars=' + generatedText.length);
      return { hookScript: input.hookEnabled ? hookScript : '', mainStory, model: provider.name + '/' + provider.model };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(provider.name + '/' + provider.model + ': ' + message);
      console.error('Recap provider ' + provider.name + ' failed: ' + message);
    }
  }

  throw new Error('Free AI providers များမှ Script အပြည့်အစုံ မရရှိပါ။ ' + failures.join(' | ').slice(0, 1200));
}

// ======================================================
// STRICT ORIGINAL SCRIPT VALIDATION
// ======================================================

function validateOriginalScript(
  generatedText: string,
  timeOffsetSeconds = 0
): OriginalScriptItem[] {
  const parsed = extractJson(generatedText) as
    | Record<string, unknown>
    | Array<unknown>;

  let rawItems: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray(parsed.items)
  ) {
    rawItems = parsed.items;
  }

  // An empty list is a valid result.
  // It means no complete source line was confidently verified.
  const accepted: OriginalScriptItem[] = [];

  for (const raw of rawItems) {
    if (
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw)
    ) {
      continue;
    }

    const item = raw as Record<string, unknown>;

    const text =
      typeof item.originalText === 'string'
        ? item.originalText
        : typeof item.text === 'string'
          ? item.text
          : '';

    const start = Number(item.startSeconds);
    const end = Number(item.endSeconds);

    const confidence =
      typeof item.confidence === 'number'
        ? item.confidence
        : typeof item.confidence === 'string' &&
          item.confidence.trim() !== ''
          ? Number(item.confidence)
          : Number.NaN;

    const sourceType = item.sourceType;

    // Reject unclear, incomplete, or unverified lines.
    if (
      !text.trim() ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      !Number.isFinite(confidence) ||
      start < 0 ||
      end <= start ||
      confidence < 0.95 ||
      confidence > 1
    ) {
      continue;
    }

    if (
      sourceType !== 'spoken_dialogue' &&
      sourceType !== 'subtitle' &&
      sourceType !== 'on_screen_text'
    ) {
      continue;
    }

    accepted.push({
      id: randomUUID(),
      startSeconds: start + timeOffsetSeconds,
      endSeconds: end + timeOffsetSeconds,
      sourceType,
      originalText: text,
      verified: true
    });
  }

  accepted.sort(
    (a, b) => a.startSeconds - b.startSeconds
  );

  return accepted;
}

// ======================================================
// GEMINI FILE API UPLOAD
// Upload the video only once.
// All fallback models reuse this uploaded file.
// ======================================================

async function uploadVideoToGemini(
  filePath: string,
  fileSize: number,
  fileName: string,
  mimeType: string,
  apiKey: string
): Promise<GeminiFile> {
  const startResponse = await fetch(
    'https://generativelanguage.googleapis.com/upload/v1beta/files',
    {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length':
          String(fileSize),
        'X-Goog-Upload-Header-Content-Type':
          mimeType,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        file: {
          display_name: fileName
        }
      }),
      signal: AbortSignal.timeout(60000)
    }
  );

  if (!startResponse.ok) {
    const message = await startResponse.text();

    throw new Error(
      `Gemini upload initialization failed: ${message.slice(0, 400)}`
    );
  }

  const uploadUrl =
    startResponse.headers.get('x-goog-upload-url');

  if (!uploadUrl) {
    throw new Error(
      'Gemini upload URL မရရှိပါ။'
    );
  }

  const fileStream = createReadStream(filePath);

  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(fileSize),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize'
    },
    body: fileStream,
    duplex: 'half',
    signal: AbortSignal.timeout(30 * 60 * 1000)
  } as unknown as RequestInit & { duplex: 'half' });

  if (!uploadResponse.ok) {
    const message = await uploadResponse.text();

    throw new Error(
      `Gemini video upload failed: ${message.slice(0, 400)}`
    );
  }

  const result = await readJsonResponse<{
    file?: GeminiFile;
  }>(uploadResponse);

  if (!result.file?.name || !result.file.uri) {
    throw new Error(
      'Gemini uploaded file information မပြည့်စုံပါ။'
    );
  }

  return result.file;
}

// ======================================================
// WAIT FOR GEMINI VIDEO PROCESSING
// ======================================================

async function waitForGeminiFile(
  fileName: string,
  apiKey: string
): Promise<GeminiFile> {
  const deadline = Date.now() + 10 * 60 * 1000;

  while (Date.now() < deadline) {
    const response = await fetch(
      `${GEMINI_BASE}/${fileName}`,
      {
        headers: {
          'x-goog-api-key': apiKey
        },
        signal: AbortSignal.timeout(30000)
      }
    );

    if (!response.ok) {
      const message = await response.text();

      throw new Error(
        `Gemini file status error: ${message.slice(0, 300)}`
      );
    }

    const file = await readJsonResponse<GeminiFile>(
      response
    );

    if (file.state === 'ACTIVE') {
      return file;
    }

    if (file.state === 'FAILED') {
      throw new Error(
        file.error?.message ||
        'Gemini ဗီဒီယိုဖိုင်ကို ပြင်ဆင်မရပါ။'
      );
    }

    await sleep(5000);
  }

  throw new Error(
    'Gemini video processing အချိန်ကျော်သွားပါတယ်။'
  );
}

// ======================================================
// GEMINI ORIGINAL TEXT EXTRACTION
// AUTOMATIC MODEL FALLBACK
// ======================================================

async function startGeminiExtraction(
  file: GeminiFile,
  mimeType: string,
  apiKey: string
): Promise<{ generatedText: string; model: string }> {
  if (!file.uri) {
    throw new Error(
      'Gemini video URI မရရှိပါ။'
    );
  }

  const primaryModel =
    process.env.GEMINI_VIDEO_MODEL ||
    'gemini-3.8-flash';

  // Models are attempted in order.
  // The uploaded video is reused for every model.
  const models = [
    primaryModel,
    'gemini-3.7-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite'
  ].filter(
    (model, index, list) =>
      list.indexOf(model) === index
  );

  const prompt = [
    'TASK: Extract only exact, clearly verified original text from this source video.',
    '',
    'THIS IS SOURCE EXTRACTION ONLY.',
    'You are NOT a narrator, translator, summarizer, or movie recap writer.',
    '',
    'SOURCE CONTENT ALLOWED:',
    '1. Clearly audible spoken dialogue.',
    '2. Clearly readable subtitles.',
    '3. Clearly readable on-screen text that is part of the source.',
    '',
    'FULL SEGMENT COVERAGE:',
    'Inspect the entire uploaded video segment from its first frame/audio sample to its final frame/audio sample.',
    'Do not stop after finding the first few lines. Continue scanning the whole segment and enumerate every distinct complete line that is clearly audible or readable.',
    'Check spoken dialogue and visible subtitles throughout the entire segment, including brief lines and lines near the beginning or end.',
    'Timestamps must be relative to this uploaded segment, with the first moment at 0 seconds.',
    '',
    'STRICT ACCURACY RULES:',
    '1. Preserve the original language and original wording exactly.',
    '2. Do not translate any text.',
    '3. Do not rewrite, paraphrase, summarize, correct, normalize, or improve grammar.',
    '4. Do not invent missing words.',
    '5. Do not infer dialogue from a character appearance or action.',
    '6. Do not create visual descriptions or scene descriptions.',
    '7. Do not guess names, relationships, places, or events.',
    '8. If any word is unclear, inaudible, partially hidden, unreadable, or uncertain, omit the entire affected line.',
    '9. Never return uncertain text or uncertainty placeholders.',
    '10. Do not use OCR guesses or audio guesses as confirmed text.',
    '11. Keep timestamps close to the actual source occurrence.',
    '12. Do not create duplicate lines that are not separately present in the source.',
    '13. Preserve original punctuation and writing as closely as possible.',
    '14. Do not add explanations or commentary.',
    '15. Do not include visual descriptions of people, objects, actions, or scenes.',
    '',
    'CONFIDENCE RULE:',
    'Only return a complete line when every word is clearly verified.',
    'Use confidence 0.95 to 1.0 only for clearly readable or clearly audible complete lines.',
    'If confidence is below 0.95, do not return that line at all.',
    'Never raise confidence just to include a line.',
    '',
    'SOURCE TYPE:',
    'Use spoken_dialogue for clearly audible speech.',
    'Use subtitle for clearly readable subtitles.',
    'Use on_screen_text for other clearly readable text visible in the video.',
    '',
    'OUTPUT:',
    'Return valid JSON only.',
    'Do not use Markdown fences.',
    'Do not include visual descriptions.',
    'Do not include translations.',
    'Do not include uncertain content.',
    '',
    'Exact structure:',
    '{"items":[{"startSeconds":0,"endSeconds":2,"sourceType":"spoken_dialogue","originalText":"exact original words","confidence":0.99}]}',
    '',
    'If no complete source line can be confidently verified, return:',
    '{"items":[]}'
  ].join('\n');

  const failures: string[] = [];

  for (const model of models) {
    console.log(
      `Trying Gemini extraction model: ${model}`
    );

    try {
      let response: globalThis.Response | null = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        response = await fetch(
          `${GEMINI_BASE}/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'x-goog-api-key': apiKey,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      fileData: {
                        mimeType: file.mimeType || mimeType,
                        fileUri: file.uri
                      }
                    },
                    {
                      text: prompt
                    }
                  ]
                }
              ],
              generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    items: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          startSeconds: { type: 'NUMBER' },
                          endSeconds: { type: 'NUMBER' },
                          sourceType: {
                            type: 'STRING',
                            enum: ['spoken_dialogue', 'subtitle', 'on_screen_text']
                          },
                          originalText: { type: 'STRING' },
                          confidence: { type: 'NUMBER' }
                        },
                        required: ['startSeconds', 'endSeconds', 'sourceType', 'originalText', 'confidence']
                      }
                    }
                  },
                  required: ['items']
                },
                maxOutputTokens: 8192,
                temperature: 0
              }
            }),
            signal: AbortSignal.timeout(30 * 60 * 1000)
          }
        );

        if (
          response.ok ||
          ![408, 429, 500, 502, 503, 504].includes(response.status) ||
          attempt === 2
        ) {
          break;
        }

        const retryAfter = Number(response.headers.get('retry-after'));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(10000, retryAfter * 1000)
          : attempt * 3000;
        console.warn(
          `Gemini ${model} returned HTTP ${response.status}; retrying once after ${delayMs}ms.`
        );
        await sleep(delayMs);
      }

      if (!response) {
        throw new Error('Gemini API response မရရှိပါ။');
      }

      if (!response.ok) {
        const message = await response.text();

        const errorMessage =
          `HTTP ${response.status}: ${message.slice(0, 400)}`;

        failures.push(
          `${model}: ${errorMessage}`
        );

        console.error(
          `Gemini model ${model} failed: ${errorMessage}`
        );

        // Immediately move to the next model for
        // temporary service and overload errors.
        if (
          [408, 429, 500, 502, 503, 504].includes(
            response.status
          )
        ) {
          continue;
        }

        // Model unavailable or unsupported:
        // try the next configured fallback model.
        if (
          response.status === 404 ||
          response.status === 400
        ) {
          continue;
        }

        throw new Error(
          `Gemini ${model} request rejected: ${errorMessage}`
        );
      }

      const result =
        await readJsonResponse<GeminiGenerateResponse>(
          response
        );

      if (result.error?.message) {
        failures.push(
          `${model}: ${result.error.message}`
        );
        continue;
      }

      if (result.promptFeedback?.blockReason) {
        throw new Error(
          `Gemini blocked the video request: ${result.promptFeedback.blockReason}`
        );
      }

      const generatedText =
        getGeminiResponseText(result);
      const finishReason = result.candidates?.[0]?.finishReason || 'UNKNOWN';
      console.log(
        `Gemini ${model} response metadata: finishReason=${finishReason}, outputChars=${generatedText.length}.`
      );

      if (finishReason === 'MAX_TOKENS') {
        failures.push(`${model}: output reached the token limit; partial script rejected.`);
        continue;
      }

      if (!generatedText) {
        failures.push(
          `${model}: Gemini returned no text`
        );
        continue;
      }

      // Confirm JSON validity before accepting a model.
      extractJson(generatedText);

      console.log(
        `Gemini extraction succeeded with model: ${model}`
      );

      return {
        generatedText,
        model
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown Gemini error';

      if (
        message.includes('blocked the video request')
      ) {
        throw error;
      }

      failures.push(
        `${model}: ${message}`
      );

      console.error(
        `Gemini fallback model ${model} failed:`,
        message
      );
    }
  }

  throw new Error(
    `Gemini extraction failed on all available models. ${failures.join(' | ')}`
  );
}

// ======================================================
// DELETE TEMPORARY GEMINI FILE
// ======================================================

async function deleteGeminiFile(
  fileName: string,
  apiKey: string
): Promise<void> {
  try {
    await fetch(
      `${GEMINI_BASE}/${fileName}`,
      {
        method: 'DELETE',
        headers: {
          'x-goog-api-key': apiKey
        },
        signal: AbortSignal.timeout(30000)
      }
    );
  } catch (error) {
    console.error(
      'Temporary Gemini file cleanup failed:',
      error
    );
  }
}

// ======================================================
// FREE ORIGINAL SCRIPT EXTRACTION (Groq Whisper + Vision)
// ======================================================

async function startFreeOriginalExtraction(
  chunkPath: string,
  clipStart: number,
  clipDuration: number,
  apiKey: string
): Promise<{ items: OriginalScriptItem[]; model: string }> {
  const audioPath = join(tmpdir(), 'recapforge-audio-' + randomUUID() + '.mp3');
  const framePrefix = join(tmpdir(), 'recapforge-frame-' + randomUUID());
  const localItems: OriginalScriptItem[] = [];
  const models: string[] = [];
  try {
    let audioBytes = Buffer.alloc(0);
    try {
      const audioStream = await runMediaCommand('ffprobe', [
        '-v', 'error', '-select_streams', 'a:0',
        '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', chunkPath
      ]);
      if (audioStream.trim()) {
        await runMediaCommand('ffmpeg', [
          '-hide_banner', '-loglevel', 'error', '-y', '-i', chunkPath,
          '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', audioPath
        ]);
        audioBytes = readFileSync(audioPath);
      }
    } catch (audioError) {
      console.warn('Groq audio extraction skipped; continuing with visual text OCR:',
        audioError instanceof Error ? audioError.message : String(audioError));
    }
    if (audioBytes.length > 0) {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(audioBytes)], { type: 'audio/mpeg' }), 'audio.mp3');
      form.append('model', process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo');
      form.append('response_format', 'verbose_json');
      form.append('timestamp_granularities[]', 'segment');
      form.append('temperature', '0');
      const transcriptionResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + apiKey }, body: form,
        signal: AbortSignal.timeout(5 * 60 * 1000)
      });
      if (!transcriptionResponse.ok) {
        throw new Error('Groq အသံမှစာသားပြောင်းမှု HTTP ' + transcriptionResponse.status + ': ' +
          (await transcriptionResponse.text()).slice(0, 350));
      }
      const transcription = await transcriptionResponse.json() as {
        segments?: Array<{ start?: number; end?: number; text?: string; avg_logprob?: number; no_speech_prob?: number }>;
        text?: string;
      };
      models.push(process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo');
      for (const segment of transcription.segments || []) {
        const text = typeof segment.text === 'string' ? segment.text.trim() : '';
        const start = Number(segment.start);
        const end = Number(segment.end);
        const logProbability = Number(segment.avg_logprob);
        const noSpeechProbability = Number(segment.no_speech_prob);
        if (!text || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
        // Be conservative: only accept segments with strong model confidence signals.
        if (!Number.isFinite(logProbability) || logProbability < -0.25 ||
            (Number.isFinite(noSpeechProbability) && noSpeechProbability > 0.08)) continue;
        localItems.push({
          id: randomUUID(), startSeconds: start + clipStart, endSeconds: end + clipStart,
          sourceType: 'spoken_dialogue', originalText: text, verified: true
        });
      }
    }

    const frameInterval = 4;
    const frameCount = Math.ceil(clipDuration / frameInterval);
    await runMediaCommand('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', chunkPath,
      '-vf', 'fps=1/' + frameInterval + ',scale=768:-1',
      '-frames:v', String(frameCount), '-q:v', '5', framePrefix + '-%03d.jpg'
    ]);
    const visionModel = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
    for (let batchStart = 0; batchStart < frameCount; batchStart += 5) {
      const content: Array<Record<string, unknown>> = [{
        type: 'text',
        text: [
          'Read ONLY exact, fully legible original text visible in these video frames. Each image is labeled with its timestamp in seconds relative to the start of the uploaded clip.',
          'Return JSON only: {"items":[{"startSeconds":0,"endSeconds":2,"sourceType":"subtitle","originalText":"exact text","confidence":0.99}]}',
          'Do not translate, summarize, infer, repair, or guess. Omit every partially hidden, blurry, clipped, or uncertain line. Prefer subtitle for dialogue captions and on_screen_text for other visible source text. Do not describe the scene. Return {"items":[]} if none are clearly readable.'
        ].join('\\n')
      }];
      for (let i = batchStart; i < Math.min(frameCount, batchStart + 5); i++) {
        const framePath = framePrefix + '-' + String(i + 1).padStart(3, '0') + '.jpg';
        if (!existsSync(framePath)) continue;
        const frameBytes = readFileSync(framePath);
        const timestamp = Math.min(clipDuration, i * frameInterval);
        content.push({ type: 'text', text: 'FRAME_TIMESTAMP_SECONDS=' + timestamp.toFixed(2) });
        content.push({
          type: 'image_url',
          image_url: { url: 'data:image/jpeg;base64,' + frameBytes.toString('base64') }
        });
      }
      if (content.length <= 1) continue;
      const visionResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: visionModel,
          messages: [{ role: 'user', content }],
          temperature: 0,
          max_tokens: 3000,
          response_format: { type: 'json_object' }
        }),
        signal: AbortSignal.timeout(3 * 60 * 1000)
      });
      if (!visionResponse.ok) {
        throw new Error('Groq Vision OCR HTTP ' + visionResponse.status + ': ' +
          (await visionResponse.text()).slice(0, 350));
      }
      const visionData = await visionResponse.json() as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      };
      const output = visionData.choices?.[0]?.message?.content || '';
      if (visionData.choices?.[0]?.finish_reason === 'length') {
        throw new Error('Groq Vision OCR output token limit ရောက်သွားပါတယ်။');
      }
      const parsed = extractJson(output) as { items?: Array<Record<string, unknown>> };
      for (const item of Array.isArray(parsed.items) ? parsed.items : []) {
        const text = typeof item.originalText === 'string' ? item.originalText.trim() : '';
        const start = Number(item.startSeconds);
        const end = Number(item.endSeconds);
        const confidence = Number(item.confidence);
        const sourceType = item.sourceType;
        if (!text || !Number.isFinite(start) || !Number.isFinite(end) ||
            end <= start || confidence < 0.95 || confidence > 1 ||
            (sourceType !== 'subtitle' && sourceType !== 'on_screen_text')) continue;
        localItems.push({
          id: randomUUID(), startSeconds: start + clipStart, endSeconds: end + clipStart,
          sourceType, originalText: text, verified: true
        });
      }
    }
    models.push(visionModel);
    return { items: localItems, model: models.join(' + ') };
  } finally {
    await unlink(audioPath).catch(() => undefined);
    for (let i = 1; i <= Math.ceil(clipDuration / 4); i++) {
      await unlink(framePrefix + '-' + String(i).padStart(3, '0') + '.jpg').catch(() => undefined);
    }
  }
}

// ======================================================
// CLOUDFLARE WORKERS AI ORIGINAL SCRIPT EXTRACTION
// Whisper ASR + Moondream 3.1 verified-frame OCR
// ======================================================

async function startCloudflareOriginalExtraction(
  chunkPath: string,
  clipStart: number,
  clipDuration: number,
  accountId: string,
  apiToken: string
): Promise<{ items: OriginalScriptItem[]; model: string }> {
  const audioPath = join(tmpdir(), 'recapforge-cf-audio-' + randomUUID() + '.mp3');
  const framePrefix = join(tmpdir(), 'recapforge-cf-frame-' + randomUUID());
  const localItems: OriginalScriptItem[] = [];
  const baseUrl = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(accountId) + '/ai/run/';

  try {
    const audioStream = await runMediaCommand('ffprobe', [
      '-v', 'error', '-select_streams', 'a:0',
      '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', chunkPath
    ]);

    if (audioStream.trim()) {
      await runMediaCommand('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y', '-i', chunkPath,
        '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', audioPath
      ]);
      const audioBytes = readFileSync(audioPath);
      if (audioBytes.length) {
        const response = await fetch(baseUrl + '@cf/openai/whisper-large-v3-turbo', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + apiToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            audio: audioBytes.toString('base64'),
            task: 'transcribe',
            condition_on_previous_text: false,
            no_speech_threshold: 0.6,
            log_prob_threshold: -0.5
          }),
          signal: AbortSignal.timeout(5 * 60 * 1000)
        });
        if (!response.ok) {
          throw new Error('Cloudflare Whisper HTTP ' + response.status + ': ' +
            (await response.text()).slice(0, 350));
        }
        const payload = await response.json() as {
          result?: {
            segments?: Array<{
              start?: number; end?: number; text?: string;
              avg_logprob?: number; no_speech_prob?: number;
            }>;
          };
          segments?: Array<{
            start?: number; end?: number; text?: string;
            avg_logprob?: number; no_speech_prob?: number;
          }>;
          success?: boolean;
          errors?: Array<{ message?: string }>;
        };
        if (payload.success === false || payload.errors?.length) {
          throw new Error('Cloudflare Whisper error: ' +
            (payload.errors || []).map((item) => item.message || '').join('; '));
        }
        const segments = payload.result?.segments || payload.segments || [];
        for (const segment of segments) {
          const text = typeof segment.text === 'string' ? segment.text.trim() : '';
          const start = Number(segment.start);
          const end = Number(segment.end);
          const logProbability = Number(segment.avg_logprob);
          const noSpeechProbability = Number(segment.no_speech_prob);
          if (!text || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
          if (!Number.isFinite(logProbability) || logProbability < -0.25 ||
              (Number.isFinite(noSpeechProbability) && noSpeechProbability > 0.08)) continue;
          localItems.push({
            id: randomUUID(),
            startSeconds: start + clipStart,
            endSeconds: end + clipStart,
            sourceType: 'spoken_dialogue',
            originalText: text,
            verified: true
          });
        }
      }
    }

    const frameInterval = 4;
    const frameCount = Math.ceil(clipDuration / frameInterval);
    await runMediaCommand('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', chunkPath,
      '-vf', 'fps=1/' + frameInterval + ',scale=768:-1',
      '-frames:v', String(frameCount), '-q:v', '5', framePrefix + '-%03d.jpg'
    ]);

    // Fast Extraction: run a small bounded batch of OCR requests concurrently.
    // This preserves the 4-second frame sampling and strict confidence checks while
    // avoiding one full network round-trip per frame in serial order.
    for (let batchStart = 0; batchStart < frameCount; batchStart += 4) {
      const batchEnd = Math.min(frameCount, batchStart + 4);
      await Promise.all(Array.from({ length: batchEnd - batchStart }, async (_, batchOffset) => {
      const i = batchStart + batchOffset;
      const framePath = framePrefix + '-' + String(i + 1).padStart(3, '0') + '.jpg';
      if (!existsSync(framePath)) continue;
      const frameBytes = readFileSync(framePath);
      const timestamp = Math.min(clipDuration, i * frameInterval);
      const image = 'data:image/jpeg;base64,' + frameBytes.toString('base64');
      const response = await fetch(baseUrl + '@cf/moondream/moondream3.1-9B-A2B', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          task: 'query',
          image,
          question: [
            'Read only exact original text that is fully visible and clearly legible in this video frame.',
            'Do not describe the scene or identify people or objects.',
            'Do not infer subtitles or reconstruct hidden, blurry, cropped, or partially visible words.',
            'If no complete text is clearly readable, return exactly {"items":[]}.',
            'Return JSON only in this exact format: {"items":[{"text":"exact original text","sourceType":"subtitle","confidence":0.99}]}',
            'Use sourceType subtitle for dialogue captions, otherwise on_screen_text.',
            'Only include confidence from 0.95 to 1.0 when every character is clearly readable.'
          ].join(' ')
        }),
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok) {
        throw new Error('Cloudflare Moondream HTTP ' + response.status + ': ' +
          (await response.text()).slice(0, 350));
      }
      const payload = await response.json() as {
        result?: { response?: string; text?: string; caption?: string };
        response?: string; text?: string; success?: boolean;
        errors?: Array<{ message?: string }>;
      };
      if (payload.success === false || payload.errors?.length) {
        throw new Error('Cloudflare Moondream error: ' +
          (payload.errors || []).map((item) => item.message || '').join('; '));
      }
      const output = payload.result?.response || payload.result?.text ||
        payload.result?.caption || payload.response || payload.text || '';
      if (!output.trim()) continue;
      let parsed: { items?: Array<Record<string, unknown>> };
      try {
        parsed = extractJson(output) as { items?: Array<Record<string, unknown>> };
      } catch {
        // Non-JSON model output is not trusted as verified source text.
        continue;
      }
      for (const item of Array.isArray(parsed.items) ? parsed.items : []) {
        const text = typeof item.text === 'string' ? item.text.trim() : '';
        const confidence = Number(item.confidence);
        const sourceType = item.sourceType;
        if (!text || !Number.isFinite(confidence) || confidence < 0.95 || confidence > 1 ||
            (sourceType !== 'subtitle' && sourceType !== 'on_screen_text')) continue;
        localItems.push({
          id: randomUUID(),
          startSeconds: timestamp + clipStart,
          endSeconds: Math.min(clipDuration, timestamp + frameInterval) + clipStart,
          sourceType,
          originalText: text,
          verified: true
        });
      }
      }));
    }

    return {
      items: localItems,
      model: '@cf/openai/whisper-large-v3-turbo + @cf/moondream/moondream3.1-9B-A2B (fast-parallel-ocr)'
    };
  } finally {
    await unlink(audioPath).catch(() => undefined);
    for (let i = 1; i <= Math.ceil(clipDuration / 4); i++) {
      await unlink(framePrefix + '-' + String(i).padStart(3, '0') + '.jpg').catch(() => undefined);
    }
  }
}

// ======================================================
// COMPLETE EXTRACTION JOB
// ======================================================

async function processExtractionJob(
  job: ExtractionJob,
  filePath: string,
  fileSize: number,
  mimeType: string,
  provider: 'free-auto' | 'groq' | 'gemini' | 'cloudflare',
  apiKey: string,
  cloudflareAccountId?: string
): Promise<void> {
  const temporaryChunks: string[] = [];
  const allVerifiedItems: OriginalScriptItem[] = [];
  const modelCounts = new Map<string, number>();

  try {
    job.status = 'processing';
    job.progress = 5;
    job.progressStage = 'Video ကြာချိန်နဲ့ အပိုင်းခွဲမှုကို စစ်ဆေးနေပါတယ်။';
    job.updatedAt = new Date().toISOString();

    const durationSeconds = await getVideoDurationSeconds(filePath);
    const totalChunks = Math.ceil(durationSeconds / EXTRACTION_CHUNK_SECONDS);
    if (totalChunks > 500) {
      throw new Error('Video အလွန်ရှည်နေပါတယ်။ အပိုင်း ၅၀၀ ထက်ကျော်လို့ လက်ရှိအခမဲ့ Server က မလုပ်ဆောင်နိုင်ပါ။');
    }

    console.log(
      `Starting complete original-script extraction: ${job.fileName}, duration=${durationSeconds.toFixed(2)}s, chunks=${totalChunks}, uploadBytes=${fileSize}.`
    );

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const coreStart = chunkIndex * EXTRACTION_CHUNK_SECONDS;
      const clipStart = Math.max(
        0,
        coreStart - (chunkIndex > 0 ? EXTRACTION_CHUNK_OVERLAP_SECONDS : 0)
      );
      const coreEnd = Math.min(
        durationSeconds,
        (chunkIndex + 1) * EXTRACTION_CHUNK_SECONDS
      );
      const clipEnd = Math.min(
        durationSeconds,
        coreEnd + (chunkIndex < totalChunks - 1 ? EXTRACTION_CHUNK_OVERLAP_SECONDS : 0)
      );
      const clipDuration = clipEnd - clipStart;
      const chunkPath = join(
        tmpdir(),
        `recapforge-${job.id}-part-${String(chunkIndex + 1).padStart(4, '0')}.mp4`
      );
      temporaryChunks.push(chunkPath);

      const progressBefore = 8 + Math.floor((chunkIndex / totalChunks) * 78);
      job.progress = progressBefore;
      job.progressStage = `Video အပိုင်း ${chunkIndex + 1}/${totalChunks} ကို ပြင်ဆင်နေပါတယ်။`;
      job.updatedAt = new Date().toISOString();

      const chunkSize = await createExtractionChunk(
        filePath,
        chunkPath,
        clipStart,
        clipDuration
      );

      const chunkName = `${job.fileName}-part-${chunkIndex + 1}.mp4`;
      console.log(
        `Extraction chunk ${chunkIndex + 1}/${totalChunks}: provider=${provider}, start=${clipStart.toFixed(2)}s, duration=${clipDuration.toFixed(2)}s, bytes=${chunkSize}.`
      );

      try {
        job.progress = Math.min(
          88,
          10 + Math.floor(((chunkIndex + 0.5) / totalChunks) * 78)
        );
        job.progressStage = provider === 'gemini'
          ? `Gemini က Video အပိုင်း ${chunkIndex + 1}/${totalChunks} ကို စစ်ဆေးနေပါတယ်။`
          : `Groq က အသံနဲ့ ဖတ်ရှုနိုင်တဲ့ စာသားကို အပိုင်း ${chunkIndex + 1}/${totalChunks} စစ်ဆေးနေပါတယ်။`;
        job.updatedAt = new Date().toISOString();

        let chunkItems: OriginalScriptItem[];
        let usedModel: string;
        if (provider === 'gemini') {
          let uploadedChunk: GeminiFile | null = null;
          try {
            uploadedChunk = await uploadVideoToGemini(chunkPath, chunkSize, chunkName, 'video/mp4', apiKey);
            if (!uploadedChunk.name) throw new Error('Gemini upload file name မရရှိပါ။');
            const activeChunk = await waitForGeminiFile(uploadedChunk.name, apiKey);
            if (!activeChunk.uri) throw new Error('Gemini upload URI မရရှိပါ။');
            const extraction = await startGeminiExtraction(activeChunk, 'video/mp4', apiKey);
            chunkItems = validateOriginalScript(extraction.generatedText, clipStart);
            usedModel = extraction.model;
          } finally {
            if (uploadedChunk?.name) await deleteGeminiFile(uploadedChunk.name, apiKey);
          }
        } else if (provider === 'cloudflare') {
          if (!cloudflareAccountId) throw new Error('CLOUDFLARE_ACCOUNT_ID မရှိပါ။');
          const extraction = await startCloudflareOriginalExtraction(
            chunkPath, clipStart, clipDuration, cloudflareAccountId, apiKey
          );
          chunkItems = extraction.items;
          usedModel = extraction.model;
        } else {
          const extraction = await startFreeOriginalExtraction(chunkPath, clipStart, clipDuration, apiKey);
          chunkItems = extraction.items;
          usedModel = extraction.model;
        }
        allVerifiedItems.push(...chunkItems);
        modelCounts.set(usedModel, (modelCounts.get(usedModel) || 0) + 1);
        console.log(`Original extraction chunk ${chunkIndex + 1}/${totalChunks} completed: ${chunkItems.length} verified lines using ${usedModel}.`);
      } finally {
        await unlink(chunkPath).catch(() => undefined);
      }

      job.progress = Math.min(
        90,
        10 + Math.floor(((chunkIndex + 1) / totalChunks) * 80)
      );
      job.progressStage = `Video အပိုင်း ${chunkIndex + 1}/${totalChunks} ပြီးပါပြီ။ နောက်အပိုင်းကို ဆက်စစ်နေပါတယ်။`;
      job.updatedAt = new Date().toISOString();
    }

    job.progress = 94;
    job.progressStage = 'အပိုင်းအားလုံးမှ ရလာတဲ့ Script တွေကို အချိန်အစဉ်လိုက် စုစည်းပြီး ထပ်နေမှုကို စစ်ဆေးနေပါတယ်။';
    job.updatedAt = new Date().toISOString();

    const items = mergeVerifiedOriginalItems(allVerifiedItems);
    if (!items.length) {
      throw new Error('Video အပိုင်းအားလုံးကို စစ်ပြီးပါပြီ။ ဒါပေမဲ့ အတည်ပြုနိုင်တဲ့ မူရင်းစာသား မတွေ့ပါ။');
    }

    const modelsUsed = [...modelCounts.entries()]
      .map(([model, count]) => `${model} (${count} အပိုင်း)`)
      .join(', ');

    job.result = {
      items,
      model: modelsUsed || 'unknown',
      totalItems: items.length,
      totalChunks,
      processedChunks: totalChunks,
      videoDurationSeconds: Number(durationSeconds.toFixed(3)),
      completenessCheck: 'all-video-chunks-processed'
    };

    job.status = 'completed';
    job.progress = 100;
    job.progressStage = `Video အပိုင်း ${totalChunks} ခုလုံး စစ်ပြီးပါပြီ။ အတည်ပြုစာသား ${items.length} ကြောင်း ရရှိပါတယ်။`;
    job.updatedAt = new Date().toISOString();

    console.log(
      `Original extraction completed: provider=${provider}, ${items.length} verified lines across ${totalChunks} chunks using ${modelsUsed}.`
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unknown extraction error';

    console.error(
      'Original extraction job failed:',
      message
    );

    job.status = 'failed';
    job.progressStage = 'အမှားဖြစ်သွားပါတယ်။';
    job.error = message;
    job.updatedAt = new Date().toISOString();
  } finally {
    for (const chunkPath of temporaryChunks) {
      await unlink(chunkPath).catch(() => undefined);
    }
    try {
      await unlink(filePath);
    } catch {
      // Temporary upload may already be removed.
    }
  }
}

// ======================================================
// HEALTH CHECK
// ======================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    app: 'RecapForge',
    message: 'Backend server is running',
    timestamp: new Date().toISOString()
  });
});

// ======================================================
// AI CONNECTION STATUS
// ======================================================

app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    success: true,
    provider: process.env.GROQ_API_KEY ? 'Groq Free AI' : 'Google Gemini',
    configured: Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY),
    extractionProviders: {
      freeAuto: Boolean(process.env.GROQ_API_KEY),
      groq: Boolean(process.env.GROQ_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      cloudflareWorkersAi: Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID &&
        /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID) &&
        isValidProviderApiKey(process.env.CLOUDFLARE_API_TOKEN)
      )
    },
    translationProviders: {
      cloudflareWorkersAi: Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID &&
        /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID) &&
        isValidProviderApiKey(process.env.CLOUDFLARE_API_TOKEN)
      ),
      automatic: Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID &&
        /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID) &&
        isValidProviderApiKey(process.env.CLOUDFLARE_API_TOKEN)
      )
    },
    model: process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo',
    fallbackModels: [
      'gemini-3.7-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite'
    ],
    capabilities: [
      'original-video-text-extraction',
      'full-video-duration-coverage',
      'chunked-30-second-extraction',
      'overlapping-segment-boundary-check',
      'timestamp-offset-preservation',
      'verified-source-lines',
      'uncertain-content-exclusion',
      'automatic-gemini-model-fallback'
    ]
  });
});

// ======================================================
// MEDIA RUNTIME CAPABILITY CHECK
// Public diagnostic only; reports availability, never exposes environment values.
// ======================================================

function inspectCommand(command: string, args: string[]): Promise<{ available: boolean; output: string }> {
  return new Promise((resolve) => {
    let output = '';
    let settled = false;
    const finish = (available: boolean) => {
      if (settled) return;
      settled = true;
      resolve({ available, output: output.slice(0, 12000) });
    };
    let child;
    try {
      child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      finish(false);
      return;
    }
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { output += chunk; });
    child.stderr.on('data', (chunk: string) => { output += chunk; });
    child.once('error', () => finish(false));
    child.once('close', (code) => finish(code === 0));
  });
}

app.get('/api/health/media', async (_req: Request, res: Response) => {
  const [ffmpeg, ffprobe, subtitles, drawtext, sidechain, myanmarFont, userId, apt] = await Promise.all([
    inspectCommand('ffmpeg', ['-version']),
    inspectCommand('ffprobe', ['-version']),
    inspectCommand('ffmpeg', ['-hide_banner', '-h', 'filter=subtitles']),
    inspectCommand('ffmpeg', ['-hide_banner', '-h', 'filter=drawtext']),
    inspectCommand('ffmpeg', ['-hide_banner', '-h', 'filter=sidechaincompress']),
    inspectCommand('fc-match', ['-f', '%{family}\\n', 'Noto Sans Myanmar']),
    inspectCommand('id', ['-u']),
    inspectCommand('apt-get', ['--version'])
  ]);
  const fontFamily = myanmarFont.output.trim().split('\\n')[0] || '';
  res.json({
    success: true,
    ffmpeg: ffmpeg.available,
    ffprobe: ffprobe.available,
    subtitlesFilter: subtitles.output.includes('Filter subtitles'),
    drawtextFilter: drawtext.output.includes('Filter drawtext'),
    sidechaincompressFilter: sidechain.output.includes('Filter sidechaincompress'),
    subtitlesProbe: subtitles.output.slice(0, 500),
    drawtextProbe: drawtext.output.slice(0, 500),
    myanmarFont: myanmarFont.available && /Noto Sans Myanmar/i.test(fontFamily),
    fontFileExists: existsSync(MEDIA_FONT_PATH),
    fontFamily: fontFamily || null,
    runtimeUserId: userId.output.trim() || null,
    aptGetAvailable: apt.available,
    mediaSmoke: mediaSmokeResult
  });
});

// ======================================================
// SINGLE-OWNER PASSWORD AUTHENTICATION
const SESSION_COOKIE = 'recapforge_session';
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

function readSessionCookie(req: Request): string | undefined {
  const item = (req.headers.cookie || '').split(';').map((v) => v.trim())
    .find((v) => v.startsWith(SESSION_COOKIE + '='));
  if (!item) return undefined;
  try {
    return decodeURIComponent(item.slice(SESSION_COOKIE.length + 1));
  } catch {
    return undefined;
  }
}

function makeSessionToken(): string {
  const payload = String(Date.now() + SESSION_MAX_AGE_SECONDS * 1000) + '.' + randomUUID();
  const signature = createHmac('sha256', process.env.SESSION_SECRET as string)
    .update(payload).digest('base64url');
  return payload + '.' + signature;
}

const loginAttempts = new Map<string, {
  count: number;
  windowStartedAt: number;
  lockedUntil: number;
}>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

function loginClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getLoginAttemptState(key: string) {
  const now = Date.now();
  let state = loginAttempts.get(key);
  if (!state || now - state.windowStartedAt >= LOGIN_WINDOW_MS) {
    state = { count: 0, windowStartedAt: now, lockedUntil: 0 };
    loginAttempts.set(key, state);
  }
  return state;
}

function sessionIsValid(req: Request): boolean {
  const secret = process.env.SESSION_SECRET;
  const token = readSessionCookie(req);
  if (!secret || !token) return false;
  const split = token.lastIndexOf('.');
  if (split < 0) return false;
  const payload = token.slice(0, split);
  const actual = Buffer.from(token.slice(split + 1));
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('base64url'));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  return Number(payload.split('.')[0]) > Date.now();
}

app.post('/api/auth/login', (req: Request, res: Response) => {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.SESSION_SECRET;
  if (!password || !secret || secret.length < 32) {
    res.status(503).json({ success: false, error: 'Backend မှာ ADMIN_PASSWORD နဲ့ အနည်းဆုံး 32 လုံးရှိတဲ့ SESSION_SECRET ကို သတ်မှတ်ပါ။' });
    return;
  }
  const clientKey = loginClientKey(req);
  const attemptState = getLoginAttemptState(clientKey);
  if (attemptState.lockedUntil > Date.now()) {
    const retrySeconds = Math.ceil((attemptState.lockedUntil - Date.now()) / 1000);
    res.setHeader('Retry-After', String(retrySeconds));
    res.status(429).json({ success: false, error: 'Password အကြိမ်များစွာ မှားနေပါတယ်။ ၁၅ မိနစ်အကြာ ပြန်စမ်းပါ။' });
    return;
  }

  const submitted = Buffer.from(String(req.body?.password || ''));
  const expected = Buffer.from(password);
  if (!submitted.length || submitted.length !== expected.length || !timingSafeEqual(submitted, expected)) {
    attemptState.count += 1;
    if (attemptState.count >= LOGIN_MAX_ATTEMPTS) {
      attemptState.lockedUntil = Date.now() + LOGIN_LOCK_MS;
      attemptState.count = 0;
    }
    res.status(401).json({ success: false, error: 'Password မှားနေပါတယ်။' });
    return;
  }
  loginAttempts.delete(clientKey);
  const token = makeSessionToken();
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=' + encodeURIComponent(token) + '; HttpOnly; Secure; SameSite=None; Path=/');
  res.json({ success: true, authenticated: true });
});

app.get('/api/auth/session', (req: Request, res: Response) => {
  const configured = Boolean(process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32);
  res.json({ success: true, configured, authenticated: configured && sessionIsValid(req) });
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0');
  res.json({ success: true });
});

// All subsequent API endpoints require the signed owner session.
app.use('/api', (req: Request, res: Response, next) => {
  if (!sessionIsValid(req)) {
    res.status(401).json({ success: false, error: 'အရင်ဆုံး Password ဖြင့် ဝင်ပါ။', code: 'AUTH_REQUIRED' });
    return;
  }
  next();
});

// ======================================================
// BURMESE EDGE READ ALOUD TTS
// This endpoint uses Microsoft's Edge Read Aloud service.
// It is not the paid Azure Speech API and has no guaranteed free-tier SLA.
// ======================================================

const EDGE_MYANMAR_VOICES = new Set([
  'my-MM-ThihaNeural',
  'my-MM-NilarNeural'
]);
const GEMINI_TTS_VOICES = new Set(['Charon', 'Kore', 'Fenrir', 'Puck']);
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
let googleTtsAccessToken = '';
let googleTtsAccessTokenExpiresAt = 0;

function splitTtsText(text: string, maxChunkLength = 2000): string[] {
  const sentences = text.match(/[^။!?]+[။!?]?/gu) || [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (Array.from(trimmed).length > maxChunkLength) {
      if (current) { chunks.push(current); current = ''; }
      const chars = Array.from(trimmed);
      for (let offset = 0; offset < chars.length; offset += maxChunkLength) chunks.push(chars.slice(offset, offset + maxChunkLength).join(''));
      continue;
    }
    if (Array.from(current + (current ? ' ' : '') + trimmed).length > maxChunkLength) {
      if (current) chunks.push(current);
      current = trimmed;
    } else current += (current ? ' ' : '') + trimmed;
  }
  if (current) chunks.push(current);
  return chunks;
}

function getGoogleServiceAccount(): { client_email: string; private_key: string; project_id?: string; token_uri?: string } {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) throw new Error('Gemini TTS မဖွင့်ရသေးပါ။ Render မှာ GOOGLE_SERVICE_ACCOUNT_JSON ကို သတ်မှတ်ပါ။');
  let parsed: any;
  try { parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')); }
  catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON ပုံစံမမှန်ပါ။ Service Account JSON ကို စစ်ပါ။'); }
  if (typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') throw new Error('Google Service Account JSON မှ client_email သို့မဟုတ် private_key မတွေ့ပါ။');
  return parsed;
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function getGoogleTtsAccessToken(account: ReturnType<typeof getGoogleServiceAccount>): Promise<string> {
  if (googleTtsAccessToken && Date.now() < googleTtsAccessTokenExpiresAt - 60_000) return googleTtsAccessToken;
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
  const unsigned = base64UrlJson({ alg: 'RS256', typ: 'JWT' }) + '.' + base64UrlJson({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: tokenUri, iat: now, exp: now + 3600
  });
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + '.' + signer.sign(account.private_key).toString('base64url');
  const tokenResponse = await fetch(tokenUri, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const tokenData: any = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || typeof tokenData.access_token !== 'string') throw new Error('Google OAuth token မရပါ။ ' + String(tokenData.error_description || tokenData.error || tokenResponse.status).slice(0, 240));
  googleTtsAccessToken = tokenData.access_token;
  googleTtsAccessTokenExpiresAt = Date.now() + Number(tokenData.expires_in || 3600) * 1000;
  return googleTtsAccessToken;
}

async function generateGeminiTtsWav(text: string, voice: string, rate: number, pitch: number, volume: number): Promise<Buffer> {
  const account = getGoogleServiceAccount();
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim() || account.project_id;
  if (!project) throw new Error('Render မှာ GOOGLE_CLOUD_PROJECT ကို သတ်မှတ်ပါ။');
  const location = (process.env.GOOGLE_TTS_LOCATION || 'us').trim();
  if (!['global', 'us', 'eu'].includes(location)) throw new Error('GOOGLE_TTS_LOCATION ကို global, us သို့မဟုတ် eu ထဲမှ ရွေးပါ။');
  const host = location === 'global' ? 'aiplatform.googleapis.com' : 'aiplatform.' + location + '.rep.googleapis.com';
  const token = await getGoogleTtsAccessToken(account);
  const pace = rate === 1 ? 'natural speaking pace' : 'speaking pace approximately ' + rate.toFixed(2) + ' times normal';
  const pitchText = pitch === 0 ? 'natural pitch' : pitch < 0 ? 'slightly lower pitch (' + pitch + ' semitones)' : 'slightly higher pitch (' + pitch + ' semitones)';
  const style = 'Speak clearly in natural spoken Burmese (Myanmar language), with ' + pace + ', ' + pitchText + ', and ' + volume + '% vocal intensity. Read the Burmese text exactly; do not translate, summarize, or add words.';
  const response = await fetch('https://' + host + '/v1/projects/' + encodeURIComponent(project) + '/locations/' + location + '/publishers/google/models/' + GEMINI_TTS_MODEL + ':generateContent', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text, speechMetadata: { style } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } }
    })
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error('Gemini TTS API အမှား: ' + String(data?.error?.message || ('Vertex AI returned HTTP ' + response.status)).slice(0, 400));
  const audioPart = data?.candidates?.[0]?.content?.parts?.find((part: any) => typeof part?.inlineData?.data === 'string');
  if (!audioPart?.inlineData?.data) throw new Error('Gemini TTS မှ WAV အသံဒေတာ မရရှိပါ။');
  return Buffer.from(audioPart.inlineData.data, 'base64');
}

function extractPcmFromWav(wav: Buffer): Buffer {
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Gemini TTS မှ WAV ဖိုင်ပုံစံ မမှန်ပါ။');
  let offset = 12, format = 0, channels = 0, sampleRate = 0, bitsPerSample = 0;
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (body + size > wav.length) throw new Error('Gemini TTS WAV chunk အရွယ်အစား မမှန်ပါ။');
    if (id === 'fmt ' && size >= 16) {
      format = wav.readUInt16LE(body); channels = wav.readUInt16LE(body + 2);
      sampleRate = wav.readUInt32LE(body + 4); bitsPerSample = wav.readUInt16LE(body + 14);
    } else if (id === 'data') {
      if (format !== 1 || channels !== 1 || sampleRate !== 24000 || bitsPerSample !== 16) throw new Error('Gemini TTS WAV format မျှော်မှန်းထားသည့် 24kHz mono PCM မဟုတ်ပါ။');
      return wav.subarray(body, body + size);
    }
    offset = body + size + (size % 2);
  }
  throw new Error('Gemini TTS WAV ထဲမှာ PCM data မတွေ့ပါ။');
}

function buildPcmWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function convertWavToMp3(wav: Buffer): Promise<Buffer> {
  const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-vn', '-codec:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const output: Buffer[] = [], errors: Buffer[] = [];
  ffmpeg.stdout.on('data', (chunk: Buffer) => output.push(Buffer.from(chunk)));
  ffmpeg.stderr.on('data', (chunk: Buffer) => errors.push(Buffer.from(chunk)));
  const finished = new Promise<void>((resolve, reject) => {
    ffmpeg.once('error', reject);
    ffmpeg.once('close', (code) => code === 0 ? resolve() : reject(new Error(Buffer.concat(errors).toString('utf8').slice(0, 300) || ('FFmpeg exited with ' + code))));
  });
  ffmpeg.stdin.end(wav);
  await finished;
  const mp3 = Buffer.concat(output);
  if (!mp3.length) throw new Error('FFmpeg မှ MP3 ဖိုင် မထုတ်ပေးနိုင်ပါ။');
  return mp3;
}

app.get('/api/voice/status', (_req: Request, res: Response) => {
  let accountProject = '';
  try { accountProject = getGoogleServiceAccount().project_id || ''; } catch { /* configuration is not ready */ }
  res.json({
    success: true,
    providers: {
      edge: { configured: true, voices: [...EDGE_MYANMAR_VOICES] },
      gemini: {
        configured: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON && (process.env.GOOGLE_CLOUD_PROJECT || accountProject)),
        model: GEMINI_TTS_MODEL, location: process.env.GOOGLE_TTS_LOCATION || 'us',
        voices: [...GEMINI_TTS_VOICES]
      }
    }
  });
});

app.post('/api/voice/generate', async (req: Request, res: Response) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const voice = typeof req.body?.voice === 'string' ? req.body.voice : '';
  const rate = Number(req.body?.rate ?? 1), pitch = Number(req.body?.pitch ?? 0), volume = Number(req.body?.volume ?? 100);
  if (!text) { res.status(400).json({ success: false, error: 'အသံထုတ်ရန် မြန်မာစာသား ထည့်ပါ။' }); return; }
  if (Array.from(text).length > 12000) { res.status(413).json({ success: false, error: 'စာသားအရှည် ၁၂,၀၀၀ လုံးထက် မကျော်ရပါ။ အပိုင်းခွဲပြီး ထုတ်ပါ။' }); return; }
  if (!EDGE_MYANMAR_VOICES.has(voice) && !GEMINI_TTS_VOICES.has(voice)) { res.status(400).json({ success: false, error: 'ရွေးချယ်ထားသော Voice ကို မထောက်ပံ့ပါ။' }); return; }
  if (!Number.isFinite(rate) || rate < 0.75 || rate > 1.5 || !Number.isFinite(pitch) || pitch < -20 || pitch > 20 || !Number.isFinite(volume) || volume < 0 || volume > 100) {
    res.status(400).json({ success: false, error: 'Voice Rate, Pitch သို့မဟုတ် Volume တန်ဖိုး မမှန်ပါ။' }); return;
  }
  try {
    if (GEMINI_TTS_VOICES.has(voice)) {
      const pcmParts: Buffer[] = [];
      for (const chunk of splitTtsText(text, 1600)) pcmParts.push(extractPcmFromWav(await generateGeminiTtsWav(chunk, voice, rate, pitch, volume)));
      const mp3 = await convertWavToMp3(buildPcmWav(Buffer.concat(pcmParts)));
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', 'attachment; filename="recapforge-' + voice.toLowerCase() + '-gemini.mp3"');
      res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-TTS-Provider', 'gemini-vertex-ai');
      res.send(mp3); return;
    }
    // Original Microsoft Edge TTS path retained for Thiha and Nilar.
    const chunks = splitTtsText(text);
    const prosody = {
      rate: (Math.round((rate - 1) * 100) >= 0 ? '+' : '') + Math.round((rate - 1) * 100) + '%',
      pitch: (pitch >= 0 ? '+' : '') + pitch + 'Hz', volume: String(volume)
    };
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', 'inline; filename="recapforge-' + (voice === 'my-MM-ThihaNeural' ? 'thiha' : 'nilar') + '.mp3"');
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-TTS-Provider', 'microsoft-edge');
    for (const chunk of chunks) {
      const tts = new EdgeTTS({ voice, lang: 'my-MM', outputFormat: 'audio-24khz-48kbitrate-mono-mp3', rate: prosody.rate, pitch: prosody.pitch, volume: prosody.volume, timeout: 120000 });
      for await (const part of tts.streamAudio(chunk)) {
        if (Buffer.isBuffer(part)) {
          if (!res.write(part)) await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
    }
    res.end();
  } catch (error) {
    console.error('Myanmar TTS generation failed:', error);
    if (!res.headersSent) res.status(502).json({ success: false, error: error instanceof Error ? error.message : 'TTS generation failed.' });
    else res.destroy(error instanceof Error ? error : undefined);
  }
});

// ORIGINAL VIDEO TEXT EXTRACTION
// ======================================================

app.post(
  '/api/ai/extract-original-script',
  async (req: Request, res: Response) => {
    const requestedProvider = String(req.headers['x-extraction-provider'] || 'free-auto');
    if (!['free-auto', 'groq', 'gemini', 'cloudflare'].includes(requestedProvider)) {
      res.status(400).json({ success: false, error: 'Original Script Provider ရွေးချယ်မှု မမှန်ပါ။' });
      return;
    }
    const provider = requestedProvider as 'free-auto' | 'groq' | 'gemini' | 'cloudflare';
    const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID || '';
    const apiKey = provider === 'gemini'
      ? process.env.GEMINI_API_KEY
      : provider === 'cloudflare'
        ? process.env.CLOUDFLARE_API_TOKEN
        : process.env.GROQ_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        success: false,
        error: provider === 'gemini'
          ? 'GEMINI_API_KEY မရှိပါ။'
          : provider === 'cloudflare'
            ? 'CLOUDFLARE_API_TOKEN မရှိပါ။ Render Backend Environment ကို စစ်ပါ။'
            : 'GROQ_API_KEY မရှိသေးပါ။ Render Backend Environment မှာ Groq API Key ထည့်ရန်လိုပါတယ်။'
      });
      return;
    }
    if (!isValidProviderApiKey(apiKey)) {
      console.error('Rejected malformed extraction API credential: provider=' + provider +
        ', length=' + apiKey.length + ', printableAscii=' + /^[\x21-\x7E]+$/.test(apiKey));
      res.status(503).json({
        success: false,
        error: provider === 'cloudflare'
          ? 'CLOUDFLARE_API_TOKEN ပုံစံမမှန်ပါ။ Render Environment မှာ API Token သက်သက်ကိုသာ ထည့်ပါ။'
          : provider === 'gemini'
            ? 'GEMINI_API_KEY ပုံစံမမှန်ပါ။'
            : 'GROQ_API_KEY ပုံစံမမှန်ပါ။'
      });
      return;
    }
    if (provider === 'cloudflare' && !/^[a-f0-9]{32}$/i.test(cloudflareAccountId)) {
      res.status(503).json({
        success: false,
        error: 'CLOUDFLARE_ACCOUNT_ID မရှိပါ သို့မဟုတ် ပုံစံမမှန်ပါ။ Render Backend Environment ကို စစ်ပါ။'
      });
      return;
    }

    const mimeType = getVideoMimeType(
      String(req.headers['content-type'] || '')
    );

    if (!mimeType) {
      res.status(400).json({
        success: false,
        error: 'ထောက်ပံ့ထားတဲ့ Video Format ကိုသာ ပို့ပါ။'
      });
      return;
    }

    const contentLengthHeader = req.headers['content-length'];
    const declaredFileSize = contentLengthHeader === undefined
      ? undefined
      : Number(contentLengthHeader);

    if (
      declaredFileSize !== undefined &&
      (!Number.isSafeInteger(declaredFileSize) ||
        declaredFileSize <= 0 ||
        declaredFileSize > MAX_VIDEO_SIZE)
    ) {
      res.status(400).json({
        success: false,
        error: 'Video ဖိုင်အရွယ်အစား မမှန်ပါ။ အများဆုံး 2GB အထိသာ ခွင့်ပြုပါတယ်။'
      });
      return;
    }

    const fileName = safeFileName(
      String(
        req.headers['x-file-name'] ||
        'uploaded-video'
      )
    );

    const jobId = randomUUID();

    const filePath = join(
      tmpdir(),
      `recapforge-${jobId}.video`
    );

    try {
      let receivedBytes = 0;
      const sizeGuard = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          receivedBytes += chunk.length;
          if (receivedBytes > MAX_VIDEO_SIZE) {
            callback(new Error('Video ဖိုင်အရွယ်အစား 2GB ထက် ကျော်နေပါတယ်။'));
            return;
          }
          callback(null, chunk);
        }
      });

      await pipeline(
        req,
        sizeGuard,
        createWriteStream(filePath)
      );

      if (
        receivedBytes <= 0 ||
        (declaredFileSize !== undefined && receivedBytes !== declaredFileSize)
      ) {
        throw new Error('Video Upload အရွယ်အစား မကိုက်ညီပါ။ ပြန်တင်ပါ။');
      }

      const fileSize = receivedBytes;
      const job: ExtractionJob = {
        id: jobId,
        status: 'uploading',
        progress: 5,
        progressStage: 'Gemini ဆီ Video ပို့ရန် ပြင်ဆင်နေပါတယ်။',
        fileName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      extractionJobs.set(jobId, job);

      void processExtractionJob(
        job,
        filePath,
        fileSize,
        mimeType,
        provider,
        apiKey,
        provider === 'cloudflare' ? cloudflareAccountId : undefined
      );

      res.status(202).json({
        success: true,
        message: 'Video လက်ခံရရှိပါပြီ။ Original Script ထုတ်ယူနေပါတယ်။',
        jobId,
        status: job.status,
        statusUrl:
          `/api/ai/extract-original-script/${jobId}`
      });
    } catch (error) {
      console.error(
        'Video receiving failed:',
        error
      );

      try {
        await unlink(filePath);
      } catch {
        // Ignore cleanup errors.
      }

      if (!res.headersSent) {
        res.status(400).json({
          success: false,
          error: 'Video ဖိုင်ကို လက်ခံမရပါ။ ပြန်လည်စမ်းသပ်ပါ။'
        });
      }
    }
  }
);

// ======================================================
// CHECK ORIGINAL EXTRACTION JOB
// ======================================================

app.get(
  '/api/ai/extract-original-script/:jobId',
  (req: Request, res: Response) => {
    const job = extractionJobs.get(
      String(req.params.jobId)
    );

    if (!job) {
      res.status(404).json({
        success: false,
        error: 'Extraction Job ကို မတွေ့ပါ။'
      });
      return;
    }

    res.json({
      success: true,
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      progressStage: job.progressStage,
      fileName: job.fileName,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      error: job.error,
      result: job.result
    });
  }
);

// ======================================================
// GEMINI RECAP SCRIPT GENERATION (SEPARATE HOOK + MAIN STORY)
// ======================================================

app.post('/api/ai/generate-recap-script', async (req: Request, res: Response) => {
  const provider = typeof req.body?.provider === 'string' ? req.body.provider : 'free-auto';
  if (!['free-auto', 'groq', 'openrouter', 'gemini'].includes(provider)) {
    res.status(400).json({ success: false, error: 'AI Provider ရွေးချယ်မှု မမှန်ပါ။' });
    return;
  }

  const body = req.body as Partial<GeminiRecapScriptInput> | undefined;
  const allowedHookDurations = [5, 8, 10, 12, 15];
  if (!body || !Array.isArray(body.originalItems) || body.originalItems.length === 0 ||
      body.originalItems.length > 2000) {
    res.status(400).json({ success: false, error: 'Original Script စာကြောင်းများ မရှိပါ သို့မဟုတ် အရေအတွက် မမှန်ပါ။' });
    return;
  }
  if (typeof body.hookEnabled !== 'boolean' ||
      !Number.isInteger(body.hookDuration) ||
      !allowedHookDurations.includes(body.hookDuration as number)) {
    res.status(400).json({ success: false, error: 'Hook ON/OFF သို့မဟုတ် ကြာချိန် မမှန်ပါ။' });
    return;
  }

  const items = body.originalItems.filter((item) =>
    item && typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim()
  ).map((item) => ({
    id: item.id.slice(0, 100),
    text: item.text.trim(),
    startSeconds: typeof item.startSeconds === 'number' && Number.isFinite(item.startSeconds)
      ? item.startSeconds : undefined,
    endSeconds: typeof item.endSeconds === 'number' && Number.isFinite(item.endSeconds)
      ? item.endSeconds : undefined,
    sourceType: typeof item.sourceType === 'string' ? item.sourceType.slice(0, 40) : undefined
  }));

  const totalSourceChars = items.reduce((total, item) => total + item.text.length, 0);
  if (!items.length || totalSourceChars > 120000) {
    res.status(413).json({ success: false, error: 'Original Script အလွန်ရှည်နေပါတယ်။ အပိုင်းခွဲပြီး ထုတ်ယူပါ။' });
    return;
  }

  const input: GeminiRecapScriptInput = {
    originalItems: items,
    style: typeof body.style === 'string' ? body.style.slice(0, 120) : 'Direct Narration Style',
    voiceTone: typeof body.voiceTone === 'string' ? body.voiceTone.slice(0, 80) : 'Natural',
    hookEnabled: body.hookEnabled,
    hookDuration: body.hookDuration as number
  };

  try {
    console.log(`Starting recap generation: provider=${provider}, items=${items.length}, sourceChars=${totalSourceChars}, hook=${input.hookEnabled}, duration=${input.hookDuration}s.`);
    const generated = await generateFreeProviderRecapScript(input, provider);
    res.json({
      success: true,
      hookScript: generated.hookScript,
      mainStory: generated.mainStory,
      model: generated.model,
      sourceItemCount: items.length,
      hookEnabled: input.hookEnabled,
      hookDuration: input.hookDuration
    });
  } catch (error) {
    console.error('Recap script generation failed:', error);
    res.status(502).json({
      success: false,
      error: error instanceof Error ? error.message : 'Recap Script ထုတ်ယူမှု မအောင်မြင်ပါ။'
    });
  }
});

// ======================================================
// AUTOMATIC ORIGINAL-SCRIPT TO BURMESE TRANSLATION
// Uses the same Cloudflare Workers AI credentials as extraction/recap.
// ======================================================

app.post('/api/ai/translate-original-script', async (req: Request, res: Response) => {
  const rawItems = req.body?.items;
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 30) {
    res.status(400).json({ success: false, error: 'ဘာသာပြန်ရန် မူရင်းစာကြောင်း ၁ ခုမှ ၃၀ ခုအထိ ပို့ပါ။' });
    return;
  }

  const items = rawItems.map((item: any) => ({
    id: typeof item?.id === 'string' ? item.id.trim().slice(0, 120) : '',
    text: typeof item?.text === 'string' ? item.text.trim().slice(0, 5000) : ''
  }));
  if (items.some((item) => !item.id || !item.text) ||
      new Set(items.map((item) => item.id)).size !== items.length) {
    res.status(400).json({ success: false, error: 'Original Script ID သို့မဟုတ် စာသား မမှန်ပါ။' });
    return;
  }

  const sourceChars = items.reduce((sum, item) => sum + item.text.length, 0);
  if (sourceChars > 24000) {
    res.status(413).json({ success: false, error: 'ဒီ Translation အပိုင်းက ရှည်လွန်းနေပါတယ်။ အပိုင်းခွဲပြီး ပို့ပါ။' });
    return;
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || '';
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !isValidProviderApiKey(token)) {
    res.status(503).json({
      success: false,
      error: 'Cloudflare Workers AI ဘာသာပြန် API မချိတ်ဆက်ရသေးပါ။ Render Backend ရှိ CLOUDFLARE_ACCOUNT_ID နှင့် CLOUDFLARE_API_TOKEN ကို စစ်ပါ။'
    });
    return;
  }

  const style = typeof req.body?.scriptStyle === 'string'
    ? req.body.scriptStyle.slice(0, 100) : 'Direct Narration Style';
  const tone = typeof req.body?.voiceTone === 'string'
    ? req.body.voiceTone.slice(0, 80) : 'Deep';

  const prompt = [
    'ROLE: Professional Myanmar movie-recap translator for natural spoken dubbing.',
    'TASK: Translate every supplied source item separately into natural spoken Myanmar Burmese.',
    'STRICT RULES:',
    '1. Return exactly one translation for every input ID, preserving the exact ID and input order.',
    '2. Translate faithfully. Never summarize, combine, split, omit, or add events.',
    '3. Do not invent names, relationships, genders, motives, dialogue, locations, powers, or facts.',
    '4. If a source line is unclear, translate only the clearly supported meaning. Never guess.',
    '5. Use natural spoken Myanmar SOV wording suitable for professional dubbing and Microsoft my-MM-ThihaNeural.',
    '6. Script Style guides wording only. Voice Tone guides delivery mood only. Neither may change source facts.',
    '7. Output Myanmar script only. No Latin, Chinese, Korean, speaker labels, markdown, notes, or commentary.',
    '8. Do not add quotation marks, brackets, emoji, or explanations.',
    'SCRIPT STYLE: ' + style,
    'VOICE TONE: ' + tone,
    'INPUT JSON:',
    JSON.stringify({ items }),
    'Return valid JSON only: {"translations":[{"id":"same input ID","text":"Myanmar translation"}]}'
  ].join('\n');

  const primaryModel = process.env.CLOUDFLARE_TRANSLATION_MODEL ||
    process.env.CLOUDFLARE_SCRIPT_MODEL ||
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const fallbackModel = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
  const models = primaryModel === fallbackModel ? [primaryModel] : [primaryModel, fallbackModel];
  const failures: string[] = [];

  for (const model of models) {
    try {
      const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
        encodeURIComponent(accountId) + '/ai/run/' + model;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: 'You are a precise professional Myanmar Burmese translator. Never alter source facts or IDs.' },
            { role: 'user', content: prompt }
          ],
          max_tokens: Math.min(6000, Math.max(1000, Math.ceil(sourceChars * 4))),
          temperature: 0.15,
          response_format: { type: 'json_object' }
        }),
        signal: AbortSignal.timeout(180000)
      });

      if (!response.ok) {
        failures.push(model + ' HTTP ' + response.status + ': ' + (await response.text()).slice(0, 250));
        continue;
      }

      const result = await readJsonResponse<{
        result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
        errors?: Array<{ message?: string }>;
      }>(response);
      const apiError = result.errors?.map((item) => item.message || '').filter(Boolean).join('; ');
      if (apiError) throw new Error(apiError);
      const generatedText = result.result?.response ||
        result.result?.choices?.[0]?.message?.content || '';
      if (!generatedText.trim()) throw new Error('Cloudflare Workers AI က ဘာသာပြန်အဖြေ မပေးပါ။');

      const parsed = extractJson(generatedText) as { translations?: unknown };
      if (!Array.isArray(parsed?.translations)) throw new Error('AI မှ translations JSON မရရှိပါ။');
      const returned = parsed.translations.map((entry: any) => ({
        id: typeof entry?.id === 'string' ? entry.id : '',
        text: typeof entry?.text === 'string' ? entry.text.trim() : ''
      }));
      const expectedIds = items.map((item) => item.id);
      if (returned.length !== expectedIds.length ||
          returned.some((entry, index) => entry.id !== expectedIds[index] || !entry.text) ||
          new Set(returned.map((entry) => entry.id)).size !== returned.length) {
        throw new Error('AI ဘာသာပြန်အဖြေမှာ ID မကိုက်ညီခြင်း သို့မဟုတ် စာသားပျောက်ဆုံးခြင်းရှိပါတယ်။ ဒီအပိုင်းကို မသိမ်းပါ။');
      }

      res.json({ success: true, provider: 'cloudflare-workers-ai', model, translations: returned });
      return;
    } catch (error) {
      failures.push(model + ': ' + (error instanceof Error ? error.message : 'unknown error'));
      console.warn('Cloudflare automatic Burmese translation failed: ' + failures[failures.length - 1]);
    }
  }

  res.status(502).json({
    success: false,
    error: 'Cloudflare AI ဘာသာပြန်မှု မအောင်မြင်ပါ။ ' + failures.join(' | ').slice(0, 700)
  });
});

// ======================================================
// DISABLE OLD IMAGE-BASED SCRIPT GENERATION
// ======================================================

app.post(
  '/api/ai/generate-script',
  (_req: Request, res: Response) => {
    res.status(410).json({
      success: false,
      error:
        'Image-based narration generation ကို ပိတ်ထားပါတယ်။ မူရင်းဗီဒီယိုမှ စာသားထုတ်ယူရန် /api/ai/extract-original-script ကို အသုံးပြုပါ။'
    });
  }
);

// ======================================================
// PREPARE SUBTITLE FILE FOR VIDEO EXPORT
// ======================================================

const pendingExportSubtitles = new Map<string, {
  projectId: string;
  filePath: string;
  createdAt: number;
  appearance: { fontSize: number; fontColor: string; background: boolean; position: 'top' | 'center' | 'bottom'; outline: boolean };
}>();

function formatSubtitleTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

app.post('/api/projects/:id/export-subtitles', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }

  const rawCues = req.body?.cues;
  if (!Array.isArray(rawCues) || rawCues.length === 0 || rawCues.length > 2000) {
    res.status(400).json({ success: false, error: 'Export လုပ်ရန် Subtitle စာသား မရှိပါ။ Subtitle အများဆုံး 2000 ခုအထိသာ ခွင့်ပြုပါတယ်။' });
    return;
  }

  const cues = rawCues
    .filter((cue: any) =>
      cue && typeof cue.text === 'string' && cue.text.trim() &&
      Number.isFinite(Number(cue.start)) && Number.isFinite(Number(cue.end)) &&
      Number(cue.start) >= 0 && Number(cue.end) > Number(cue.start) &&
      cue.text.length <= 4000
    )
    .sort((a: any, b: any) => Number(a.start) - Number(b.start));

  if (!cues.length) {
    res.status(400).json({ success: false, error: 'မှန်ကန်သော Subtitle စာသားနှင့် Timing မတွေ့ပါ။' });
    return;
  }

  const rawAppearance = req.body?.appearance || {};
  const requestedFontSize = Number(rawAppearance.fontSize ?? 32);
  const appearance = {
    fontSize: Number.isFinite(requestedFontSize) ? Math.min(64, Math.max(16, requestedFontSize)) : 32,
    fontColor: typeof rawAppearance.fontColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawAppearance.fontColor) ? rawAppearance.fontColor : '#ffffff',
    background: rawAppearance.background === true,
    position: (['top', 'center', 'bottom'].includes(rawAppearance.position) ? rawAppearance.position : 'bottom') as 'top' | 'center' | 'bottom',
    outline: rawAppearance.outline !== false
  };

  const srt = cues.map((cue: any, index: number) => {
    const text = String(cue.text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    return `${index + 1}\n${formatSubtitleTimestamp(Number(cue.start))} --> ${formatSubtitleTimestamp(Number(cue.end))}\n${text}`;
  }).join('\n\n');

  const token = randomUUID();
  const filePath = join(tmpdir(), `recapforge-subtitles-${token}.srt`);
  try {
    await writeFile(filePath, srt, 'utf8');
    const now = Date.now();
    for (const [oldToken, entry] of pendingExportSubtitles) {
      if (now - entry.createdAt > 30 * 60 * 1000) {
        pendingExportSubtitles.delete(oldToken);
        void unlink(entry.filePath).catch(() => undefined);
      }
    }
    pendingExportSubtitles.set(token, { projectId: project.id, filePath, createdAt: now, appearance });
    res.status(201).json({ success: true, subtitleToken: token, cueCount: cues.length });
  } catch (error) {
    await unlink(filePath).catch(() => undefined);
    console.error('Subtitle export preparation failed:', error);
    res.status(500).json({ success: false, error: 'Subtitle ဖိုင် ပြင်ဆင်မရပါ။' });
  }
});

// ======================================================
// PREPARE GENERATED TTS AUDIO FOR VIDEO EXPORT
// ======================================================

const pendingExportVoices = new Map<string, { projectId: string; filePath: string; createdAt: number }>();
const pendingExportMusic = new Map<string, { projectId: string; filePath: string; createdAt: number }>();
const pendingExportLogos = new Map<string, { projectId: string; filePath: string; createdAt: number; contentType: string }>();
type PendingExportDownload = {
  projectId: string;
  filePath: string;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: number;
};
const pendingExportDownloads = new Map<string, PendingExportDownload>();
type PendingExportUpload = {
  projectId: string;
  filePath: string;
  fileName: string;
  contentType: string;
  totalBytes: number;
  receivedBytes: number;
  createdAt: number;
  complete: boolean;
  uploading: boolean;
  lastChunkStart?: number;
  lastChunkEnd?: number;
};
const pendingExportUploads = new Map<string, PendingExportUpload>();
const EXPORT_UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;
const EXPORT_UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024;

function cleanupExpiredExportUploads(now = Date.now()): void {
  for (const [token, entry] of pendingExportUploads) {
    if (!entry.uploading && now - entry.createdAt > EXPORT_UPLOAD_TTL_MS) {
      pendingExportUploads.delete(token);
      void unlink(entry.filePath).catch(() => undefined);
    }
  }
}

const exportUploadCleanupTimer = setInterval(cleanupExpiredExportUploads, 15 * 60 * 1000);
exportUploadCleanupTimer.unref();

const EXPORT_DOWNLOAD_TTL_MS = 2 * 60 * 60 * 1000;

function cleanupExpiredExportDownloads(now = Date.now()): void {
  for (const [token, entry] of pendingExportDownloads) {
    if (now - entry.createdAt > EXPORT_DOWNLOAD_TTL_MS) {
      pendingExportDownloads.delete(token);
      void unlink(entry.filePath).catch(() => undefined);
    }
  }
}

const exportDownloadCleanupTimer = setInterval(cleanupExpiredExportDownloads, 15 * 60 * 1000);
exportDownloadCleanupTimer.unref();

const MAX_EXPORT_VOICE_SIZE = 100 * 1024 * 1024;

app.post('/api/projects/:id/export-voice', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('audio/') && !contentType.includes('application/octet-stream')) {
    res.status(415).json({ success: false, error: 'TTS အသံဖိုင် Format မမှန်ပါ။ MP3 Audio လိုအပ်ပါတယ်။' });
    return;
  }

  const token = randomUUID();
  const voiceExtension = contentType.includes('audio/wav') || contentType.includes('audio/x-wav') ? 'wav' : 'mp3';
  const filePath = join(tmpdir(), `recapforge-voice-${token}.${voiceExtension}`);
  let receivedBytes = 0;
  try {
    const sizeGuard = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        receivedBytes += chunk.length;
        if (receivedBytes > MAX_EXPORT_VOICE_SIZE) {
          callback(new Error('TTS အသံဖိုင်အရွယ်အစား 100MB ထက် ကျော်နေပါတယ်။'));
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, sizeGuard, createWriteStream(filePath));
    if (!receivedBytes) throw new Error('Export အတွက် TTS MP3 မရရှိပါ။');

    const now = Date.now();
    for (const [oldToken, entry] of pendingExportVoices) {
      if (now - entry.createdAt > 30 * 60 * 1000) {
        pendingExportVoices.delete(oldToken);
        void unlink(entry.filePath).catch(() => undefined);
      }
    }
    pendingExportVoices.set(token, { projectId: project.id, filePath, createdAt: now });
    res.status(201).json({ success: true, voiceToken: token, bytes: receivedBytes });
  } catch (error) {
    await unlink(filePath).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'TTS ဖိုင် ပြင်ဆင်မရပါ။';
    res.status(message.includes('100MB') ? 413 : 400).json({ success: false, error: message });
  }
});

// ======================================================
// FFMPEG VIDEO EXPORT
// Requires the FFmpeg executable to be installed on the backend host.
// Accepts the source video as a streamed request body and returns a rendered file.
// ======================================================

const EXPORT_FORMATS = new Set(['mp4', 'webm']);
const EXPORT_PRESETS = new Set(['youtube', 'tiktok', 'shorts', 'custom']);

function hasAudioStream(filePath: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'a:0',
      '-show_entries', 'stream=index',
      '-of', 'csv=p=0',
      filePath
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { output += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-2000); });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve(Boolean(output.trim()));
      else reject(new Error(`FFprobe Audio စစ်ဆေးမရပါ: ${stderr}`));
    });
  });
}

function checkFfprobeAvailable(): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', ['-hide_banner', '-version'], {
      stdio: ['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-1200);
    });
    child.once('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('FFprobe ကို Backend Server မှာ မတွေ့ပါ။'));
      } else reject(error);
    });
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFprobe စတင်မရပါ: ${stderr}`));
    });
  });
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-6000);
    });
    child.once('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('FFmpeg ကို Backend Server မှာ မတွေ့ပါ။ Server Host တွင် FFmpeg install လုပ်ရန် လိုအပ်ပါတယ်။'));
      } else reject(error);
    });
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg Export မအောင်မြင်ပါ: ${stderr.slice(-1800)}`));
    });
  });
}

app.post('/api/projects/:id/export-music', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('audio/')) {
    res.status(415).json({ success: false, error: 'Background Music အတွက် Audio ဖိုင်သာ အသုံးပြုနိုင်ပါတယ်။' });
    return;
  }

  const token = randomUUID();
  const filePath = join(tmpdir(), `recapforge-music-${token}`);
  let receivedBytes = 0;
  try {
    const sizeGuard = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        receivedBytes += chunk.length;
        if (receivedBytes > 100 * 1024 * 1024) {
          callback(new Error('Background Music ဖိုင်အရွယ်အစား 100MB ထက် ကျော်နေပါတယ်။'));
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, sizeGuard, createWriteStream(filePath));
    if (!receivedBytes) throw new Error('Background Music ဖိုင် မရရှိပါ။');
    const now = Date.now();
    for (const [oldToken, entry] of pendingExportMusic) {
      if (now - entry.createdAt > 30 * 60 * 1000) {
        pendingExportMusic.delete(oldToken);
        void unlink(entry.filePath).catch(() => undefined);
      }
    }
    pendingExportMusic.set(token, { projectId: project.id, filePath, createdAt: now });
    res.status(201).json({ success: true, musicToken: token, bytes: receivedBytes });
  } catch (error) {
    await unlink(filePath).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Background Music ပြင်ဆင်မရပါ။';
    res.status(message.includes('100MB') ? 413 : 400).json({ success: false, error: message });
  }
});

app.post('/api/projects/:id/export-logo', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }
  const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const extensions: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp'
  };
  const extension = extensions[contentType];
  if (!extension) {
    res.status(415).json({ success: false, error: 'Logo အတွက် PNG, JPG သို့မဟုတ် WebP ပုံဖိုင်ကိုသာ အသုံးပြုပါ။' });
    return;
  }
  const token = randomUUID();
  const filePath = join(tmpdir(), `recapforge-logo-${token}.${extension}`);
  let receivedBytes = 0;
  try {
    const sizeGuard = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        receivedBytes += chunk.length;
        if (receivedBytes > 20 * 1024 * 1024) {
          callback(new Error('Logo ဖိုင်အရွယ်အစား 20MB ထက် ကျော်နေပါတယ်။'));
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, sizeGuard, createWriteStream(filePath));
    if (!receivedBytes) throw new Error('Logo ပုံဖိုင် မရရှိပါ။');
    const now = Date.now();
    for (const [oldToken, entry] of pendingExportLogos) {
      if (now - entry.createdAt > 30 * 60 * 1000) {
        pendingExportLogos.delete(oldToken);
        void unlink(entry.filePath).catch(() => undefined);
      }
    }
    pendingExportLogos.set(token, { projectId: project.id, filePath, createdAt: now, contentType });
    res.status(201).json({ success: true, logoToken: token, bytes: receivedBytes });
  } catch (error) {
    await unlink(filePath).catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Logo ပုံဖိုင် ပြင်ဆင်မရပါ။';
    res.status(message.includes('20MB') ? 413 : 400).json({ success: false, error: message });
  }
});

// ======================================================
// CHUNKED SOURCE VIDEO UPLOAD
// Each request stays below Cloudflare's 100MB Free-plan body limit.
// ======================================================

app.post('/api/projects/:id/export-upload', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }

  const fileName = String(req.body?.fileName || '').trim().slice(0, 255);
  const contentType = String(req.body?.contentType || '').split(';')[0].trim().toLowerCase();
  const totalBytes = Number(req.body?.size);
  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  const mimeByExtension: Record<string, string> = {
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
    mkv: 'video/x-matroska', mpeg: 'video/mpeg', mpg: 'video/mpeg',
    avi: 'video/x-msvideo', flv: 'video/x-flv', wmv: 'video/x-ms-wmv',
    '3gp': 'video/3gpp'
  };
  const mimeType = getVideoMimeType(contentType) || mimeByExtension[extension];

  if (!fileName || !mimeType || !Number.isSafeInteger(totalBytes) || totalBytes <= 0 || totalBytes > MAX_VIDEO_SIZE) {
    res.status(400).json({ success: false, error: 'Video ဖိုင်အမည်၊ Format သို့မဟုတ် အရွယ်အစား မမှန်ပါ။ အများဆုံး 2GB အထိသာ ခွင့်ပြုပါတယ်။' });
    return;
  }

  try {
    await runFfmpeg(['-hide_banner', '-version']);
    await checkFfprobeAvailable();
  } catch (error) {
    console.error('Chunked export upload preflight failed:', error);
    res.status(503).json({ success: false, error: 'Backend မှာ FFmpeg/FFprobe အဆင်သင့်မဖြစ်သေးပါ။' });
    return;
  }

  cleanupExpiredExportUploads();
  const uploadId = randomUUID();
  const filePath = join(tmpdir(), `recapforge-upload-${uploadId}-input`);
  pendingExportUploads.set(uploadId, {
    projectId: project.id,
    filePath,
    fileName,
    contentType: mimeType,
    totalBytes,
    receivedBytes: 0,
    createdAt: Date.now(),
    complete: false,
    uploading: false
  });

  res.status(201).json({
    success: true,
    uploadId,
    chunkSizeBytes: EXPORT_UPLOAD_CHUNK_SIZE,
    totalBytes
  });
});

app.put('/api/projects/:id/export-upload/:uploadId', async (req: Request, res: Response) => {
  cleanupExpiredExportUploads();
  const projectId = String(req.params.id);
  const uploadId = String(req.params.uploadId);
  const entry = pendingExportUploads.get(uploadId);

  if (!entry || entry.projectId !== projectId) {
    res.status(404).json({ success: false, error: 'Video Upload Session မတွေ့ပါ။ Upload ကို ပြန်စပါ။' });
    return;
  }
  if (entry.uploading) {
    res.status(409).json({ success: false, error: 'Video အပိုင်းတစ်ခု Upload လုပ်နေဆဲ ဖြစ်ပါတယ်။' });
    return;
  }

  const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(String(req.headers['content-range'] || '').trim());
  if (!range) {
    res.status(400).json({ success: false, error: 'Video Upload Content-Range မမှန်ပါ။' });
    return;
  }

  const start = Number(range[1]);
  const end = Number(range[2]);
  const total = Number(range[3]);
  const expectedChunkBytes = end - start + 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || total !== entry.totalBytes ||
      end < start || end >= total ||
      expectedChunkBytes <= 0 || expectedChunkBytes > EXPORT_UPLOAD_CHUNK_SIZE) {
    res.status(416).json({ success: false, error: 'Video Upload အပိုင်းအစ အစီအစဉ် မမှန်ပါ။ ပြန်စတင်ပါ။' });
    return;
  }

  // A mobile connection can drop after the server stored a chunk but before
  // the browser received its acknowledgement. Accept an exact retry safely.
  if (start < entry.receivedBytes) {
    if (entry.lastChunkStart === start && entry.lastChunkEnd === end && end + 1 === entry.receivedBytes) {
      res.json({
        success: true,
        receivedBytes: entry.receivedBytes,
        totalBytes: entry.totalBytes,
        complete: entry.complete,
        duplicate: true
      });
    } else {
      res.status(416).json({ success: false, error: 'Video Upload အပိုင်းအစ အစီအစဉ် မမှန်ပါ။ ပြန်စတင်ပါ။' });
    }
    return;
  }
  if (start !== entry.receivedBytes) {
    if (entry.complete) {
      res.status(409).json({ success: false, error: 'Video Upload ပြီးဆုံးပြီးသား ဖြစ်ပါတယ်။ Export ကို ဆက်လုပ်ပါ။' });
      return;
    }
    res.status(416).json({ success: false, error: 'Video Upload အပိုင်းအစ အစီအစဉ် မမှန်ပါ။ ပြန်စတင်ပါ။' });
    return;
  }
  if (entry.complete) {
    res.status(409).json({ success: false, error: 'Video Upload ပြီးဆုံးပြီးသား ဖြစ်ပါတယ်။ Export ကို ဆက်လုပ်ပါ။' });
    return;
  }

  entry.uploading = true;
  const chunkPath = join(tmpdir(), `recapforge-upload-${uploadId}-${start}.part`);
  let chunkBytes = 0;
  try {
    const sizeGuard = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        chunkBytes += chunk.length;
        if (chunkBytes > expectedChunkBytes) {
          callback(new Error('Video Upload အပိုင်းအရွယ်အစား သတ်မှတ်ချက်ထက် ကျော်နေပါတယ်။'));
          return;
        }
        callback(null, chunk);
      }
    });
    await pipeline(req, sizeGuard, createWriteStream(chunkPath));
    if (chunkBytes !== expectedChunkBytes) {
      throw new Error('Video Upload အပိုင်းအပြည့် မရောက်သေးပါ။ ပြန် Upload လုပ်ပါ။');
    }

    await pipeline(
      createReadStream(chunkPath),
      createWriteStream(entry.filePath, { flags: start === 0 ? 'w' : 'a' })
    );
    entry.lastChunkStart = start;
    entry.lastChunkEnd = end;
    entry.receivedBytes += chunkBytes;
    entry.createdAt = Date.now();
    entry.complete = entry.receivedBytes === entry.totalBytes;
    res.json({
      success: true,
      receivedBytes: entry.receivedBytes,
      totalBytes: entry.totalBytes,
      complete: entry.complete
    });
  } catch (error) {
    // Keep the upload session so the phone can retry the interrupted chunk.
    // Roll back any partial append before allowing another request at this offset.
    await truncate(entry.filePath, entry.receivedBytes).catch(() => undefined);
    entry.createdAt = Date.now();
    const message = error instanceof Error ? error.message : 'Video Upload မအောင်မြင်ပါ။';
    console.error(`Chunked video upload failed: upload=${uploadId}, received=${entry.receivedBytes}`, error);
    if (!res.headersSent && !res.destroyed) {
      res.status(message.includes('ကျော်နေပါတယ်') ? 413 : 400).json({
        success: false,
        retryable: !message.includes('ကျော်နေပါတယ်'),
        receivedBytes: entry.receivedBytes,
        error: message
      });
    }
  } finally {
    entry.uploading = false;
    await unlink(chunkPath).catch(() => undefined);
  }
});

app.post('/api/projects/:id/export', async (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));
  if (!project) {
    res.status(404).json({ success: false, error: 'Project ကို မတွေ့ပါ။' });
    return;
  }

  const uploadToken = String(req.body?.uploadId || '');
  const uploadEntry = uploadToken ? pendingExportUploads.get(uploadToken) : undefined;
  if (uploadToken && (!uploadEntry || uploadEntry.projectId !== project.id || !uploadEntry.complete ||
      uploadEntry.receivedBytes !== uploadEntry.totalBytes || uploadEntry.uploading)) {
    res.status(400).json({ success: false, error: 'မူရင်း Video Upload မပြည့်စုံသေးပါ။ Video ကို ပြန် Upload လုပ်ပါ။' });
    return;
  }
  if (!uploadToken && String(req.headers['content-type'] || '').includes('application/json')) {
    res.status(400).json({ success: false, error: 'Export အတွက် Video Upload ID မရရှိပါ။' });
    return;
  }

  const musicToken = String(req.headers['x-music-token'] || '');
  const musicEntry = musicToken ? pendingExportMusic.get(musicToken) : undefined;
  if (musicToken && (!musicEntry || musicEntry.projectId !== project.id)) {
    res.status(400).json({ success: false, error: 'Music Export Session သက်တမ်းကုန်သွားပါပြီ။ ပြန်ရွေးပါ။' });
    return;
  }

  const voiceToken = String(req.headers['x-voice-token'] || '');
  const voiceEntry = voiceToken ? pendingExportVoices.get(voiceToken) : undefined;
  if (voiceToken && (!voiceEntry || voiceEntry.projectId !== project.id)) {
    res.status(400).json({ success: false, error: 'TTS Export Session သက်တမ်းကုန်သွားပါပြီ။ Voice ကို ပြန်ထုတ်ပြီး Export လုပ်ပါ။' });
    return;
  }

  const logoToken = String(req.headers['x-logo-token'] || '');
  const logoEntry = logoToken ? pendingExportLogos.get(logoToken) : undefined;
  if (logoToken && (!logoEntry || logoEntry.projectId !== project.id)) {
    res.status(400).json({ success: false, error: 'Logo Export Session သက်တမ်းကုန်သွားပါပြီ။ Logo ကို ပြန်ရွေးပါ။' });
    return;
  }

  const subtitleToken = String(req.headers['x-subtitle-token'] || '');
  const subtitleEntry = subtitleToken ? pendingExportSubtitles.get(subtitleToken) : undefined;
  if (subtitleToken && (!subtitleEntry || subtitleEntry.projectId !== project.id)) {
    res.status(400).json({ success: false, error: 'Subtitle Export Session သက်တမ်းကုန်သွားပါပြီ။ ပြန်လည် Export လုပ်ပါ။' });
    return;
  }

  const durationMinutes = Number(req.headers['x-export-duration'] || 5);
  const resolution = String(req.headers['x-export-resolution'] || '1080p');
  const format = String(req.headers['x-export-format'] || 'mp4');
  const quality = String(req.headers['x-export-quality'] || 'high');
  const platform = String(req.headers['x-export-platform'] || 'youtube');
  const encodedFileName = String(req.headers['x-file-name'] || 'uploaded-video');
  let fileNameHeader = encodedFileName;
  try { fileNameHeader = decodeURIComponent(encodedFileName); } catch { /* Use the encoded name safely. */ }
  const sourceExtension = fileNameHeader.split('.').pop()?.toLowerCase() || '';
  const mimeByExtension: Record<string, string> = {
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
    mkv: 'video/x-matroska', mpeg: 'video/mpeg', mpg: 'video/mpeg',
    avi: 'video/x-msvideo', flv: 'video/x-flv', wmv: 'video/x-ms-wmv',
    '3gp': 'video/3gpp'
  };
  const mimeType = getVideoMimeType(String(req.headers['content-type'] || '')) ||
    mimeByExtension[sourceExtension] || null;
  const extension = format === 'webm' ? 'webm' : 'mp4';

  if (!mimeType || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 10 ||
      !['720p', '1080p'].includes(resolution) || !EXPORT_FORMATS.has(format) ||
      !['standard', 'high'].includes(quality) || !EXPORT_PRESETS.has(platform)) {
    res.status(400).json({ success: false, error: 'Export Settings သို့မဟုတ် Video Format မမှန်ပါ။' });
    return;
  }

  // Check the FFmpeg executable before accepting a potentially very large upload.
  // This avoids making the user upload up to 2GB only to fail because FFmpeg is absent.
  try {
    await runFfmpeg(['-hide_banner', '-version']);
    await checkFfprobeAvailable();
  } catch (error) {
    console.error('FFmpeg preflight failed:', error);
    if (subtitleEntry) {
      pendingExportSubtitles.delete(subtitleToken);
      await unlink(subtitleEntry.filePath).catch(() => undefined);
    }
    if (voiceEntry) {
      pendingExportVoices.delete(voiceToken);
      await unlink(voiceEntry.filePath).catch(() => undefined);
    }
    if (musicEntry) {
      pendingExportMusic.delete(musicToken);
      await unlink(musicEntry.filePath).catch(() => undefined);
    }
    if (logoEntry) {
      pendingExportLogos.delete(logoToken);
      await unlink(logoEntry.filePath).catch(() => undefined);
    }
    if (uploadEntry) {
      pendingExportUploads.delete(uploadToken);
      await unlink(uploadEntry.filePath).catch(() => undefined);
    }
    res.status(503).json({
      success: false,
      error: 'ဒီ Server မှာ FFmpeg သို့မဟုတ် FFprobe မတပ်ဆင်ရသေးပါ။ Video ကို Upload မလုပ်မီ Hosting Server နှစ်ခုလုံးကို install လုပ်ပေးရန် လိုအပ်ပါတယ်။'
    });
    return;
  }

  const jobId = randomUUID();
  const inputPath = uploadEntry?.filePath || join(tmpdir(), `recapforge-export-${jobId}-input`);
  const outputPath = join(tmpdir(), `recapforge-export-${jobId}.${extension}`);
  let watermarkTextPath = '';
  let receivedBytes = uploadEntry?.receivedBytes || 0;
  let keepOutputFile = false;

  try {
    if (uploadEntry) {
      const uploadedStats = await stat(inputPath);
      if (!uploadedStats.isFile() || uploadedStats.size !== uploadEntry.totalBytes) {
        throw new Error('Upload လုပ်ထားသော Video ဖိုင် အပြည့်အစုံ မရရှိပါ။ ပြန် Upload လုပ်ပါ။');
      }
      pendingExportUploads.delete(uploadToken);
    } else {
      const sizeGuard = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          receivedBytes += chunk.length;
          if (receivedBytes > MAX_VIDEO_SIZE) {
            callback(new Error('Video ဖိုင်အရွယ်အစား 2GB ထက် ကျော်နေပါတယ်။'));
            return;
          }
          callback(null, chunk);
        }
      });
      await pipeline(req, sizeGuard, createWriteStream(inputPath));
      if (receivedBytes <= 0) throw new Error('Export လုပ်ရန် Video ဖိုင် မရရှိပါ။');
    }

    const height = resolution === '720p' ? 720 : 1080;
    const width = height * (platform === 'tiktok' || platform === 'shorts' ? 9 / 16 : 16 / 9);
    const targetWidth = Math.round(width / 2) * 2;
    const targetHeight = height;
    const readNumber = (name: string, fallback: number, min: number, max: number) => {
      const raw = Number(req.headers[name] ?? fallback);
      return Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : fallback;
    };
    const brightness = readNumber('x-effect-brightness', 100, 0, 200);
    const contrast = readNumber('x-effect-contrast', 100, 0, 200);
    const saturation = readNumber('x-effect-saturation', 100, 0, 200);
    const musicVolume = readNumber('x-music-volume', 15, 0, 100) / 100;
    const blur = readNumber('x-effect-blur', 0, 0, 20);
    const rotation = readNumber('x-effect-rotation', 0, 0, 270);
    const flipHorizontal = String(req.headers['x-effect-flip-horizontal'] || 'false') === 'true';
    const flipVertical = String(req.headers['x-effect-flip-vertical'] || 'false') === 'true';
    const zoom = readNumber('x-effect-zoom', 100, 50, 300) / 100;
    const positionX = readNumber('x-effect-position-x', 0, -200, 200) * (targetWidth / 1920);
    const positionY = readNumber('x-effect-position-y', 0, -200, 200) * (targetHeight / 1080);
    const watermarkEnabled = String(req.headers['x-effect-watermark-enabled'] || 'false') === 'true';
    const encodedWatermarkText = String(req.headers['x-effect-watermark-text'] || '');
    let decodedWatermarkText = encodedWatermarkText;
    try { decodedWatermarkText = decodeURIComponent(encodedWatermarkText); } catch { /* Keep safe encoded input. */ }
    const watermarkText = decodedWatermarkText.replace(/[\\r\\n\\u0000-\\u001f]/g, ' ').trim().slice(0, 120);
    const watermarkPosition = String(req.headers['x-effect-watermark-position'] || 'bottom-right');
    const watermarkOpacity = readNumber('x-effect-watermark-opacity', 70, 0, 100) / 100;

    const videoFilters: string[] = ['setpts=PTS-STARTPTS'];
    if (rotation === 90) videoFilters.push('transpose=1');
    else if (rotation === 180) videoFilters.push('hflip', 'vflip');
    else if (rotation === 270) videoFilters.push('transpose=2');
    if (flipHorizontal) videoFilters.push('hflip');
    if (flipVertical) videoFilters.push('vflip');
    videoFilters.push(`eq=brightness=${(brightness - 100) / 100}:contrast=${contrast / 100}:saturation=${saturation / 100}`);
    if (blur > 0) videoFilters.push(`boxblur=${Math.max(1, Math.round(blur / 2))}:1`);
    videoFilters.push(`scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=increase`);
    if (zoom === 1) {
      videoFilters.push(`crop=${targetWidth}:${targetHeight}:x=max(0\\,min(iw-ow\\,(iw-ow)/2-${positionX.toFixed(2)})):y=max(0\\,min(ih-oh\\,(ih-oh)/2-${positionY.toFixed(2)}))`);
    }
    if (zoom !== 1) {
      videoFilters.push(
        `scale=trunc(${targetWidth}*${zoom}/2)*2:trunc(${targetHeight}*${zoom}/2)*2`,
        `pad=max(iw,${targetWidth}):max(ih,${targetHeight}):(ow-iw)/2:(oh-ih)/2`,
        `crop=${targetWidth}:${targetHeight}:x=max(0\\,min(iw-ow\\,(iw-ow)/2-${positionX.toFixed(2)})):y=max(0\\,min(ih-oh\\,(ih-oh)/2-${positionY.toFixed(2)}))`
      );
    }
    if (subtitleEntry) {
      const subtitlePath = subtitleEntry.filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      const style = subtitleEntry.appearance;
      const rgb = style.fontColor.slice(1);
      const assColor = `&H00${rgb.slice(4, 6)}${rgb.slice(2, 4)}${rgb.slice(0, 2)}`.toUpperCase();
      const alignment = style.position === 'top' ? 8 : style.position === 'center' ? 5 : 2;
      const borderStyle = style.background ? 3 : 1;
      const outline = style.background ? 0 : style.outline ? 2 : 0;
      const shadow = !style.background && style.outline ? 1 : 0;
      const fontSize = Math.max(12, Math.round(style.fontSize * 0.85));
      const escapedFontDir = MEDIA_FONT_DIR.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      videoFilters.push(`subtitles='${subtitlePath}':fontsdir='${escapedFontDir}':force_style='Fontname=Noto Sans Myanmar,FontSize=${fontSize},PrimaryColour=${assColor},OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=${borderStyle},Outline=${outline},Shadow=${shadow},Alignment=${alignment},MarginV=${Math.round(targetHeight * 0.025)}'`);
    }
    if (watermarkEnabled && watermarkText) {
      watermarkTextPath = join(tmpdir(), `recapforge-watermark-${jobId}.txt`);
      await writeFile(watermarkTextPath, watermarkText, 'utf8');
      const escapedTextPath = watermarkTextPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      const watermarkMargin = Math.max(16, Math.round(targetWidth * 0.025));
      const position = ({
        'top-left': `x=${watermarkMargin}:y=${watermarkMargin}`,
        'top-right': `x=w-tw-${watermarkMargin}:y=${watermarkMargin}`,
        'bottom-left': `x=${watermarkMargin}:y=h-th-${watermarkMargin}`,
        'bottom-right': `x=w-tw-${watermarkMargin}:y=h-th-${watermarkMargin}`
      } as Record<string, string>)[watermarkPosition] || `x=w-tw-${watermarkMargin}:y=h-th-${watermarkMargin}`;
      const escapedFontPath = MEDIA_FONT_PATH.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      videoFilters.push(`drawtext=textfile='${escapedTextPath}':fontfile='${escapedFontPath}':fontcolor=white@${watermarkOpacity.toFixed(2)}:fontsize=h*0.035:${position}:shadowcolor=black@0.65:shadowx=2:shadowy=2`);
    }
    videoFilters.push('setsar=1', 'fps=30');
    const filter = videoFilters.join(',');
    const logoOpacity = readNumber('x-logo-opacity', 85, 0, 100) / 100;
    const logoPosition = String(req.headers['x-logo-position'] || 'bottom-right');
    const videoCodec = format === 'mp4' ? 'libx264' : 'libvpx-vp9';
    const audioCodec = format === 'mp4' ? 'aac' : 'libopus';
    const crf = format === 'mp4'
      ? (quality === 'high' ? '20' : '25')
      : (quality === 'high' ? '30' : '36');
    const sourceHasAudio = (voiceEntry || musicEntry) ? await hasAudioStream(inputPath) : false;
    const audioInputs: string[] = [];
    const audioFilters: string[] = [];
    let nextAudioInput = 1;

    // Put added tracks on one 48 kHz timeline and reset generated audio to zero.
    // This removes MP3 encoder-delay drift against the video and burned subtitles.
    if (sourceHasAudio) {
      audioFilters.push('[0:a:0]aresample=48000:async=1:first_pts=0,volume=0.22[original_base]');
    }
    if (voiceEntry) {
      audioInputs.push('-i', voiceEntry.filePath);
      audioFilters.push(`[${nextAudioInput}:a:0]aresample=48000:async=1:first_pts=0,asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11[voice]`);
      nextAudioInput += 1;
    }
    if (musicEntry) {
      audioInputs.push('-stream_loop', '-1', '-i', musicEntry.filePath);
      audioFilters.push(`[${nextAudioInput}:a:0]aresample=48000:async=1:first_pts=0,asetpts=PTS-STARTPTS,volume=${musicVolume.toFixed(2)}[music]`);
      nextAudioInput += 1;
    }

    const mixLabels: string[] = [];
    let voiceMixLabel = '[voice]';
    if (voiceEntry) {
      const voiceSplitLabels: string[] = [];
      if (musicEntry) voiceSplitLabels.push('[voice_music_sc]');
      if (sourceHasAudio) voiceSplitLabels.push('[voice_source_sc]');
      if (voiceSplitLabels.length) {
        voiceSplitLabels.push('[voice_mix]');
        audioFilters.push(`[voice]asplit=${voiceSplitLabels.length}${voiceSplitLabels.join('')}`);
        voiceMixLabel = '[voice_mix]';
      }
      if (musicEntry) {
        audioFilters.push('[music][voice_music_sc]sidechaincompress=threshold=0.02:ratio=8:attack=25:release=650[ducked_music]');
      }
      if (sourceHasAudio) {
        audioFilters.push('[original_base][voice_source_sc]sidechaincompress=threshold=0.025:ratio=5:attack=25:release=700[ducked_original]');
      }
    }

    if (sourceHasAudio) mixLabels.push(voiceEntry ? '[ducked_original]' : '[original_base]');
    if (voiceEntry) mixLabels.push(voiceMixLabel);
    if (musicEntry) mixLabels.push(voiceEntry ? '[ducked_music]' : '[music]');
    if (mixLabels.length > 1) {
      audioFilters.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=longest:dropout_transition=2:normalize=0,alimiter=limit=0.95[aout]`);
    }
    const audioMixFilter = audioFilters.join(';');
    const hasAdditionalAudio = Boolean(voiceEntry || musicEntry);
    const logoInputIndex = 1 + (voiceEntry ? 1 : 0) + (musicEntry ? 1 : 0);
    const hasLogo = Boolean(logoEntry);
    const logoMargin = Math.max(16, Math.round(targetWidth * 0.025));
    const logoX = logoPosition.endsWith('left') ? String(logoMargin) : `W-w-${logoMargin}`;
    const logoY = logoPosition.startsWith('top') ? String(logoMargin) : `H-h-${logoMargin}`;
    const logoFilter = hasLogo
      ? `[0:v]${filter}[base];[${logoInputIndex}:v:0]scale=w='min(iw, min(${targetWidth}*0.20, ${targetHeight}*0.20*dar))':h='min(ih, min(${targetHeight}*0.20, ${targetWidth}*0.20/dar))':force_original_aspect_ratio=decrease,format=rgba,colorchannelmixer=aa=${logoOpacity.toFixed(2)}[logo];[base][logo]overlay=${logoX}:${logoY}:format=auto:eof_action=repeat[vout]`
      : '';
    const complexFilters = [logoFilter, audioMixFilter].filter(Boolean).join(';');
    const args = [
      '-y', '-i', inputPath,
      ...audioInputs,
      ...(hasLogo ? ['-i', logoEntry!.filePath] : []),
      '-t', String(durationMinutes * 60),
      ...(hasLogo ? ['-filter_complex', complexFilters, '-map', '[vout]'] : ['-vf', filter, '-map', '0:v:0']),
      ...(hasAdditionalAudio ? [
        ...(!hasLogo ? ['-filter_complex', audioMixFilter] : []),
        '-map', mixLabels.length === 1 ? mixLabels[0] : '[aout]'
      ] : ['-map', '0:a?']),
      '-c:v', videoCodec,
      '-crf', crf,
      ...(format === 'mp4' ? ['-preset', 'veryfast'] : ['-deadline', 'good', '-cpu-used', '2']),
      '-c:a', audioCodec,
      '-b:a', '128k',
      ...(format === 'mp4' ? ['-movflags', '+faststart'] : []),
      outputPath
    ];

    console.log(`Video export started: job=${jobId}, project=${project.id}, format=${format}, duration=${durationMinutes}m, inputBytes=${receivedBytes}`);
    await runFfmpeg(args);
    const outputStats = await stat(outputPath);
    if (!outputStats.size) throw new Error('FFmpeg က ဗလာဖိုင် ထုတ်ပေးထားပါတယ်။');

    const probe = await inspectCommand('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=format_name,duration,size',
      '-show_entries', 'stream=codec_type,codec_name,width,height',
      '-of', 'json',
      outputPath
    ]);
    if (!probe.available) throw new Error(`Export MP4 ကို FFprobe ဖြင့် အတည်မပြုနိုင်ပါ: ${probe.output || 'FFprobe failed'}`);
    let verifiedOutput: { format?: { format_name?: string; duration?: string }; streams?: Array<{ codec_type?: string }> };
    try { verifiedOutput = JSON.parse(probe.output); }
    catch { throw new Error('FFprobe က Export ဖိုင်အချက်အလက်ကို ဖတ်မရပါ။'); }
    const formatNames = String(verifiedOutput.format?.format_name || '').split(',');
    const hasVideo = (verifiedOutput.streams || []).some((stream) => stream.codec_type === 'video');
    const durationSeconds = Number(verifiedOutput.format?.duration || 0);
    if ((format === 'mp4' && !formatNames.some((name) => ['mp4', 'mov'].includes(name))) ||
        (format === 'webm' && !formatNames.includes('webm')) ||
        !hasVideo || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error('Export ဖိုင်သည် မှန်ကန်သော Video Container မဟုတ်ပါ။ FFprobe စစ်ဆေးမှု မအောင်မြင်ပါ။');
    }
    console.log(`Video export verified: job=${jobId}, bytes=${outputStats.size}, duration=${durationSeconds.toFixed(2)}s, container=${formatNames.join(',')}`);

    cleanupExpiredExportDownloads();
    const downloadToken = randomUUID();
    const downloadFileName = `recapforge-${safeFileName(project.name)}.${extension}`;
    const contentType = format === 'mp4' ? 'video/mp4' : 'video/webm';
    pendingExportDownloads.set(downloadToken, {
      projectId: project.id,
      filePath: outputPath,
      fileName: downloadFileName,
      contentType,
      size: outputStats.size,
      createdAt: Date.now()
    });
    keepOutputFile = true;
    console.log(`Video export ready for download: job=${jobId}, token=${downloadToken}, bytes=${outputStats.size}`);
    res.status(201).json({
      success: true,
      downloadToken,
      downloadUrl: `/api/projects/${encodeURIComponent(project.id)}/export-download/${downloadToken}`,
      fileName: downloadFileName,
      contentType,
      bytes: outputStats.size,
      durationSeconds
    });
  } catch (error) {
    console.error(`FFmpeg export failed: job=${jobId}`, error);
    if (!res.headersSent) {
      const message = error instanceof Error ? error.message : 'Video Export မအောင်မြင်ပါ။';
      res.status(message.includes('FFmpeg ကို Backend') ? 503 : 400)
        .json({ success: false, error: message });
    } else {
      res.destroy(error instanceof Error ? error : undefined);
    }
  } finally {
    await Promise.all([inputPath, watermarkTextPath].filter(Boolean).map((path) => unlink(path).catch(() => undefined)));
    if (!keepOutputFile) await unlink(outputPath).catch(() => undefined);
    if (subtitleEntry) {
      pendingExportSubtitles.delete(subtitleToken);
      await unlink(subtitleEntry.filePath).catch(() => undefined);
    }
    if (voiceEntry) {
      pendingExportVoices.delete(voiceToken);
      await unlink(voiceEntry.filePath).catch(() => undefined);
    }
    if (musicEntry) {
      pendingExportMusic.delete(musicToken);
      await unlink(musicEntry.filePath).catch(() => undefined);
    }
    if (logoEntry) {
      pendingExportLogos.delete(logoToken);
      await unlink(logoEntry.filePath).catch(() => undefined);
    }
  }
});

// ======================================================
// STREAM VERIFIED EXPORT FILES TO THE BROWSER
// Supports normal downloads, HEAD checks, and resumable byte-range requests.
// ======================================================

app.get('/api/projects/:id/export-download/:token', async (req: Request, res: Response) => {
  cleanupExpiredExportDownloads();
  const projectId = String(req.params.id);
  const token = String(req.params.token);
  const entry = pendingExportDownloads.get(token);

  if (!entry || entry.projectId !== projectId) {
    res.status(404).json({ success: false, error: 'Download ဖိုင် သက်တမ်းကုန်သွားပါပြီ။ Video ကို ပြန် Export လုပ်ပါ။' });
    return;
  }
  // Extend the retention window when a download or resume request starts.
  entry.createdAt = Date.now();

  try {
    const currentStats = await stat(entry.filePath);
    if (!currentStats.isFile() || currentStats.size !== entry.size || currentStats.size <= 0) {
      throw new Error('Export file is missing or incomplete.');
    }
  } catch {
    pendingExportDownloads.delete(token);
    await unlink(entry.filePath).catch(() => undefined);
    res.status(410).json({ success: false, error: 'Download ဖိုင်ကို Server မှာ မတွေ့တော့ပါ။ Video ကို ပြန် Export လုပ်ပါ။' });
    return;
  }

  let start = 0;
  let end = entry.size - 1;
  let statusCode = 200;
  const rangeHeader = req.headers.range;

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (!match[1] && !match[2])) {
      res.setHeader('Content-Range', `bytes */${entry.size}`);
      res.status(416).end();
      return;
    }

    if (!match[1]) {
      const suffixLength = Number(match[2]);
      if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
        res.setHeader('Content-Range', `bytes */${entry.size}`);
        res.status(416).end();
        return;
      }
      start = Math.max(0, entry.size - suffixLength);
    } else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(entry.size - 1, Number(match[2]));
    }

    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || start >= entry.size || end < start) {
      res.setHeader('Content-Range', `bytes */${entry.size}`);
      res.status(416).end();
      return;
    }
    statusCode = 206;
  }

  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Content-Length', String(end - start + 1));
  res.setHeader('Content-Disposition', `attachment; filename="${entry.fileName}"`);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (statusCode === 206) {
    res.setHeader('Content-Range', `bytes ${start}-${end}/${entry.size}`);
  }
  res.status(statusCode);

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  try {
    await pipeline(createReadStream(entry.filePath, { start, end }), res);
    console.log(`Export download completed: token=${token}, bytes=${end - start + 1}, range=${statusCode === 206}`);
  } catch (error) {
    console.error(`Export download stream failed: token=${token}`, error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: 'MP4 Download ပို့မရပါ။ ပြန်ကြိုးစားပါ။' });
    } else {
      res.destroy(error instanceof Error ? error : undefined);
    }
  }
});

// ======================================================
// API INFORMATION
// ======================================================

app.get('/api', (_req: Request, res: Response) => {
  res.json({
    success: true,
    name: 'RecapForge API',
    version: '3.1.0',
    endpoints: [
      'GET /api/health',
      'GET /api/ai/status',
      'POST /api/voice/generate (authenticated MP3)',
      'POST /api/projects/:id/export (FFmpeg video render)',
      'POST /api/ai/extract-original-script',
      'GET /api/ai/extract-original-script/:jobId',
      'POST /api/ai/generate-script (disabled)',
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

// ======================================================
// GET ALL PROJECTS
// ======================================================

app.get('/api/projects', (_req: Request, res: Response) => {
  res.json({
    success: true,
    projects
  });
});

// ======================================================
// GET ONE PROJECT
// ======================================================

app.get('/api/projects/:id', (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));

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

// ======================================================
// CREATE PROJECT
// ======================================================

app.post('/api/projects', (req: Request, res: Response) => {
  const name = String(
    req.body?.name || ''
  ).trim();

  const description = String(
    req.body?.description || ''
  ).trim();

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

// ======================================================
// UPDATE PROJECT
// ======================================================

app.put('/api/projects/:id', (req: Request, res: Response) => {
  const project = findProject(String(req.params.id));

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
    project.description = String(
      body.description
    ).trim();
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

// ======================================================
// SAVE VIDEO METADATA
// ======================================================

app.post(
  '/api/projects/:id/video',
  (req: Request, res: Response) => {
    const project = findProject(String(req.params.id));

    if (!project) {
      res.status(404).json({
        success: false,
        error: 'Project not found'
      });
      return;
    }

    const name = String(
      req.body?.name || ''
    ).trim();

    const size = Number(req.body?.size);
    const type = String(req.body?.type || '');
    const duration = Number(req.body?.duration);

    if (
      !name ||
      !Number.isFinite(size) ||
      size <= 0
    ) {
      res.status(400).json({
        success: false,
        error: 'Valid video name and size are required'
      });
      return;
    }

    project.videoName = name;
    project.videoSize = size;
    project.videoType = type;

    if (
      Number.isFinite(duration) &&
      duration > 0
    ) {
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
  }
);

// ======================================================
// DELETE PROJECT
// ======================================================

app.delete(
  '/api/projects/:id',
  (req: Request, res: Response) => {
    const index = projects.findIndex(
      (project) => project.id === String(req.params.id)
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
  }
);

// ======================================================
// GET PROJECT HISTORY
// ======================================================

app.get('/api/history', (_req: Request, res: Response) => {
  res.json({
    success: true,
    history
  });
});

// ======================================================
// CLEAR PROJECT HISTORY
// ======================================================

app.delete('/api/history', (_req: Request, res: Response) => {
  history.length = 0;
  savePersistentState();

  res.json({
    success: true,
    message: 'Project history cleared'
  });
});

// ======================================================
// 404 HANDLER
// ======================================================

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API endpoint not found'
  });
});

// ======================================================
// ERROR HANDLER
// ======================================================

app.use((
  error: Error,
  _req: Request,
  res: Response,
  _next: express.NextFunction
) => {
  console.error('API Error:', error);

  if (res.headersSent) {
    return;
  }

  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// ======================================================
// START SERVER
// ======================================================

async function ensureMyanmarFont(): Promise<void> {
  mkdirSync(MEDIA_FONT_DIR, { recursive: true });
  if (!existsSync(MEDIA_FONT_PATH)) {
    const response = await fetch(MEDIA_FONT_URL, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Myanmar font download failed: HTTP ${response.status}`);
    const fontData = Buffer.from(await response.arrayBuffer());
    if (fontData.length < 50000) throw new Error('Downloaded Myanmar font file is unexpectedly small.');
    await writeFile(MEDIA_FONT_PATH, fontData);
  }
  process.env.HOME = MEDIA_FONT_HOME;
  const cache = await inspectCommand('fc-cache', ['-f', MEDIA_FONT_DIR]);
  if (!cache.available) throw new Error('Fontconfig cache refresh failed for Noto Sans Myanmar.');
  const match = await inspectCommand('fc-match', ['-f', '%{family}\\n', 'Noto Sans Myanmar']);
  if (!match.output.includes('Noto Sans Myanmar')) throw new Error('Noto Sans Myanmar font was not discovered by fontconfig.');
  console.log('Noto Sans Myanmar font is ready for FFmpeg exports.');
}

async function runRuntimeMediaSmokeTest(): Promise<{ success: boolean; duration?: number; error?: string }> {
  const subtitlePath = join(tmpdir(), 'recapforge-runtime-smoke.srt');
  const watermarkPath = join(tmpdir(), 'recapforge-runtime-smoke.txt');
  const outputPath = join(tmpdir(), 'recapforge-runtime-smoke.mp4');
  try {
    await writeFile(subtitlePath, '1\n00:00:00,000 --> 00:00:00,900\nမြန်မာစာ စမ်းသပ်ချက်\n', 'utf8');
    await writeFile(watermarkPath, 'RecapForge စမ်းသပ်ချက်', 'utf8');
    const escapeFilterPath = (value: string) => value.replace(/:/g, '\\:').replace(/'/g, "\\'");
    const subtitleFile = escapeFilterPath(subtitlePath);
    const watermarkFile = escapeFilterPath(watermarkPath);
    const fontFile = escapeFilterPath(MEDIA_FONT_PATH);
    const fontDir = escapeFilterPath(MEDIA_FONT_DIR);
    const videoFilter = `subtitles='${subtitleFile}':fontsdir='${fontDir}':force_style='Fontname=Noto Sans Myanmar,FontSize=22',drawtext=textfile='${watermarkFile}':fontfile='${fontFile}':fontcolor=white:fontsize=18:x=10:y=10`;
    const encode = await inspectCommand('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=black:s=320x240:d=1',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1',
      '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1',
      '-filter_complex', '[1:a][2:a]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=250[mixed]',
      '-vf', videoFilter,
      '-map', '0:v:0', '-map', '[mixed]',
      '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      '-shortest', outputPath
    ]);
    if (!encode.available) throw new Error('FFmpeg smoke encode failed.');
    const probe = await inspectCommand('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', outputPath
    ]);
    const duration = Number(probe.output.trim());
    if (!probe.available || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('FFprobe could not verify the smoke MP4.');
    }
    return { success: true, duration };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Media smoke test failed.' };
  } finally {
    await Promise.all([subtitlePath, watermarkPath, outputPath].map((file) => unlink(file).catch(() => undefined)));
  }
}

async function startServer(): Promise<void> {
  try {
    await ensureMyanmarFont();
  } catch (error) {
    console.warn('Myanmar subtitle/watermark font unavailable:', error);
  }
  mediaSmokeResult = await runRuntimeMediaSmokeTest();
  if (!mediaSmokeResult.success) console.warn('Runtime FFmpeg smoke test failed:', mediaSmokeResult.error);
  else console.log('Runtime FFmpeg smoke test passed:', mediaSmokeResult.duration, 'seconds');
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`RecapForge API running on port ${PORT}`);
  });
  server.requestTimeout = 60 * 60 * 1000;
  server.timeout = 60 * 60 * 1000;
}

void startServer();
