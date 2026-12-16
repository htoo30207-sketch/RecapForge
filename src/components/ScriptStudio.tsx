
import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Save,
  RefreshCw,
  Film,
  Clock,
  AlertCircle,
  FileText,
  Sparkles,
  Download,
} from 'lucide-react';

import type { RecapProject } from '../types/project';
import type { ImportedVideo } from '../services/videoService';
import { detectScenesAutomatically, type SceneItem } from './SceneDetector';
import { getProjectStorageItem, setProjectStorageItem, removeProjectStorageItem } from '../utils/projectStorage';

interface ImportedBurmeseScene {
  id: string;
  start: number;
  end: number;
  text: string;
}

interface ScriptStudioProps {
  project: RecapProject | null;
  video: ImportedVideo | null;
  scriptStyle: string;
  voiceTone: string;
  onImportedTranslationsChange?: (scenes: ImportedBurmeseScene[]) => void;
  onWorkflowStatusChange?: (status: {
    originalScriptReady: boolean;
    hookReady: boolean;
    mainStoryReady: boolean;
    extracting: boolean;
    generatingRecap: boolean;
  }) => void;
}

interface SavedScenePayload {
  projectId: string;
  projectName: string;
  videoName: string;
  scenes: SceneItem[];
}

interface SceneScript {
  sceneId: string;
  text: string;
}

interface OriginalScriptItem {
  id: string;
  start?: number;
  end?: number;
  text: string;
  sourceType?: string;
  confidence?: number;
}

interface ExtractionJob {
  id?: string;
  jobId?: string;
  status?: string;
  progress?: number;
  progressStage?: string;
  error?: string;
  message?: string;
  result?: {
    items?: OriginalScriptItem[];
  };
  items?: OriginalScriptItem[];
}

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const POLL_INTERVAL = 4000;
const MAX_POLL_TIME = 30 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function formatTime(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) {
    return '--:--.---';
  }

  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remaining = Math.floor(safe % 60);
  const milliseconds = Math.floor((safe % 1) * 1000);

  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

function readSavedScripts(key: string): Record<string, string> {
  const saved = getProjectStorageItem(key);
  const result: Record<string, string> = {};

  if (!saved) return result;

  try {
    const parsed = JSON.parse(saved);

    if (Array.isArray(parsed)) {
      parsed.forEach((item: SceneScript) => {
        if (
          item &&
          typeof item.sceneId === 'string' &&
          typeof item.text === 'string'
        ) {
          result[item.sceneId] = item.text;
        }
      });
    }
  } catch {
    console.error('Saved scripts could not be parsed.');
  }

  return result;
}

function readOriginalItems(key: string): OriginalScriptItem[] {
  try {
    const saved = getProjectStorageItem(key);

    if (!saved) return [];

    const parsed = JSON.parse(saved);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.text === 'string'
    );
  } catch {
    console.error('Saved original script could not be parsed.');
    return [];
  }
}

function getJobPayload(data: any): ExtractionJob {
  if (data?.job && typeof data.job === 'object') {
    return data.job as ExtractionJob;
  }

  if (data?.data?.job && typeof data.data.job === 'object') {
    return data.data.job as ExtractionJob;
  }

  if (data?.data && typeof data.data === 'object') {
    return data.data as ExtractionJob;
  }

  return data as ExtractionJob;
}

function normalizeOriginalItems(
  job: ExtractionJob
): OriginalScriptItem[] {
  const candidates =
    job.result?.items ||
    job.items ||
    [];

  if (!Array.isArray(candidates)) {
    return [];
  }

  return candidates
    .filter((item: any) => {
      if (!item || typeof item !== 'object') return false;

      const text =
        typeof item.text === 'string'
          ? item.text
          : typeof item.originalText === 'string'
            ? item.originalText
            : '';

      return text.trim().length > 0;
    })
    .map((item: any, index: number) => ({
      id:
        typeof item.id === 'string'
          ? item.id
          : typeof item.sceneId === 'string'
            ? item.sceneId
            : `original-${index + 1}`,
      start:
        typeof item.start === 'number'
          ? item.start
          : typeof item.startSeconds === 'number'
            ? item.startSeconds
            : undefined,
      end:
        typeof item.end === 'number'
          ? item.end
          : typeof item.endSeconds === 'number'
            ? item.endSeconds
            : undefined,
      text:
        typeof item.text === 'string'
          ? item.text
          : item.originalText,
      sourceType:
        typeof item.sourceType === 'string'
          ? item.sourceType
          : undefined,
      confidence:
        typeof item.confidence === 'number'
          ? item.confidence
          : undefined,
    }));
}

async function readResponse(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    throw new Error(`HTTP ${response.status}: Server Response ဖတ်မရပါ။`);
  }
}

function getUploadMimeType(file: File): string {
  const allowedTypes = new Set([
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-matroska',
    'video/mpeg',
    'video/avi',
    'video/x-msvideo',
    'video/x-flv',
    'video/x-ms-wmv',
    'video/3gpp',
  ]);
  if (allowedTypes.has(file.type.toLowerCase())) return file.type;

  const extension = file.name.split('.').pop()?.toLowerCase();
  const mimeByExtension: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    mpeg: 'video/mpeg',
    mpg: 'video/mpeg',
    avi: 'video/x-msvideo',
    flv: 'video/x-flv',
    wmv: 'video/x-ms-wmv',
    '3gp': 'video/3gpp',
  };
  return extension ? mimeByExtension[extension] || '' : '';
}

async function uploadVideoForExtraction(
  file: File,
  provider: string,
  onProgress: (percent: number) => void
): Promise<string> {
  const mimeType = getUploadMimeType(file);
  if (!mimeType) {
    throw new Error('ဒီ Video Format ကို Backend က မထောက်ပံ့ပါ။ MP4, WebM, MOV, MKV ကို ရွေးပါ။');
  }

  const data = await new Promise<any>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/api/ai/extract-original-script`);
    xhr.withCredentials = true;
    xhr.timeout = 30 * 60 * 1000;
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-Extraction-Provider', provider);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onerror = () => reject(new Error('Video Upload လုပ်ရာမှာ Network ချိတ်ဆက်မှု ပြတ်တောက်သွားပါတယ်။'));
    xhr.ontimeout = () => reject(new Error('Video Upload အချိန်ကျော်သွားပါတယ်။ Internet ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်စမ်းပါ။'));
    xhr.onabort = () => reject(new Error('Video Upload ကို ရပ်တန့်လိုက်ပါတယ်။'));
    xhr.onload = () => {
      let payload: any;
      try {
        payload = JSON.parse(xhr.responseText || '{}');
      } catch {
        reject(new Error(`HTTP ${xhr.status}: Server Response ဖတ်မရပါ။`));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || payload.success !== true) {
        reject(new Error(payload.error || payload.message || `Video Upload မအောင်မြင်ပါ။ HTTP ${xhr.status}`));
        return;
      }
      resolve(payload);
    };
    xhr.send(file);
  });

  const jobId = data.jobId || data.job?.jobId || data.job?.id || data.id;
  if (typeof jobId !== 'string' || !jobId) {
    throw new Error('Backend မှ Extraction Job ID မရရှိပါ။');
  }
  return jobId;
}

async function pollExtractionJob(
  jobId: string,
  onStatus: (status: string, progress: number, stage: string) => void
): Promise<OriginalScriptItem[]> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < MAX_POLL_TIME) {
    const response = await fetch(
      `${API_URL}/api/ai/extract-original-script/${encodeURIComponent(jobId)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(30000),
      }
    );

    const data = await readResponse(response);

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.message ||
        `Extraction Status မရရှိပါ။ HTTP ${response.status}`
      );
    }

    const job = getJobPayload(data);
    const status = String(job.status || '').toLowerCase();

    onStatus(status || 'processing', typeof job.progress === 'number' ? job.progress : 0, typeof job.progressStage === 'string' ? job.progressStage : 'AI က Video ကို စစ်ဆေးနေပါတယ်။');

    if (status === 'completed' || status === 'complete') {
      const items = normalizeOriginalItems(job);

      if (!items.length) {
        throw new Error(
          'Extraction ပြီးဆုံးသော်လည်း Original Script မရရှိပါ။'
        );
      }

      return items;
    }

    if (status === 'failed' || status === 'error') {
      throw new Error(
        job.error ||
        job.message ||
        'Original Script Extraction မအောင်မြင်ပါ။'
      );
    }

    await sleep(POLL_INTERVAL);
  }

  throw new Error(
    'Extraction စောင့်ဆိုင်းချိန် ကျော်လွန်သွားပါတယ်။ Backend Status ကို စစ်ဆေးပါ။'
  );
}

export default function ScriptStudio({
  project,
  video,
  scriptStyle,
  voiceTone,
  onImportedTranslationsChange,
  onWorkflowStatusChange,
}: ScriptStudioProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [videoName, setVideoName] = useState('');
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [originalItems, setOriginalItems] = useState<OriginalScriptItem[]>([]);
  const [translationJson, setTranslationJson] = useState('');
  const [importedTranslations, setImportedTranslations] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractionStatus, setExtractionStatus] = useState('');
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionStage, setExtractionStage] = useState('');
  const [hookEnabled, setHookEnabled] = useState(true);
  const [hookDuration, setHookDuration] = useState(10);
  const [generatedHookScript, setGeneratedHookScript] = useState('');
  const [generatedMainStory, setGeneratedMainStory] = useState('');
  const [generatingRecap, setGeneratingRecap] = useState(false);
  const [recapProgress, setRecapProgress] = useState(0);
  const [recapStage, setRecapStage] = useState('');
  const [recapModel, setRecapModel] = useState('');
  const recapProvider = 'cloudflare';
  const extractionProvider = 'cloudflare';

  useEffect(() => {
    onWorkflowStatusChange?.({
      originalScriptReady: originalItems.length > 0,
      hookReady: !hookEnabled || Boolean(generatedHookScript.trim()),
      mainStoryReady: Boolean(generatedMainStory.trim()),
      extracting,
      generatingRecap,
    });
  }, [
    onWorkflowStatusChange,
    originalItems.length,
    hookEnabled,
    generatedHookScript,
    generatedMainStory,
    extracting,
    generatingRecap,
  ]);

  const sceneStorageKey = project
    ? `recapforge-scenes-${project.id}`
    : '';

  const scriptStorageKey = project
    ? `recapforge-scripts-${project.id}`
    : '';

  const originalStorageKey = project
    ? `recapforge-original-script-${project.id}`
    : '';

  const recapStorageKey = project
    ? `recapforge-recap-script-${project.id}`
    : '';

  useEffect(() => {
    if (!recapStorageKey) {
      setGeneratedHookScript('');
      setGeneratedMainStory('');
      setRecapModel('');
      return;
    }
    try {
      const saved = getProjectStorageItem(recapStorageKey);
      const parsed = saved ? JSON.parse(saved) : null;
      setGeneratedHookScript(typeof parsed?.hookScript === 'string' ? parsed.hookScript : '');
      setGeneratedMainStory(typeof parsed?.mainStory === 'string' ? parsed.mainStory : '');
      setRecapModel(typeof parsed?.model === 'string' ? parsed.model : '');
    } catch (error) {
      console.warn('Saved Hook/Main Story could not be restored:', error);
      setGeneratedHookScript('');
      setGeneratedMainStory('');
      setRecapModel('');
    }
  }, [project?.id, recapStorageKey]);

  function persistRecapDraft(
    hookScript = generatedHookScript,
    mainStory = generatedMainStory,
    model = recapModel
  ) {
    if (!recapStorageKey) return;
    try {
      setProjectStorageItem(recapStorageKey, JSON.stringify({ hookScript, mainStory, model }));
    } catch (error) {
      console.warn('Hook/Main Story could not be saved:', error);
    }
  }

  function updateHookDraft(value: string) {
    setGeneratedHookScript(value);
    persistRecapDraft(value, generatedMainStory, recapModel);
  }

  function updateMainStoryDraft(value: string) {
    setGeneratedMainStory(value);
    persistRecapDraft(generatedHookScript, value, recapModel);
  }

  const validScenes = useMemo(
    () => [...scenes].sort((a, b) => a.start - b.start),
    [scenes]
  );

  useEffect(() => {
    if (!onImportedTranslationsChange) return;
    const importedScenes = originalItems
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(importedTranslations, item.id) &&
        typeof item.start === 'number' &&
        Number.isFinite(item.start) &&
        typeof item.end === 'number' &&
        Number.isFinite(item.end) &&
        item.end > item.start
      )
      .map((item) => ({
        id: item.id,
        start: item.start as number,
        end: item.end as number,
        text: importedTranslations[item.id],
      }));
    onImportedTranslationsChange(importedScenes);
  }, [originalItems, importedTranslations, onImportedTranslationsChange]);

  useEffect(() => {
    if (!project) {
      setScenes([]);
      setScripts({});
      setOriginalItems([]);
      setImportedTranslations({});
      setTranslationJson('');
      setVideoName('');
      setMessage('');
      return;
    }

    setLoading(true);

    try {
      const savedScenes = getProjectStorageItem(
        `recapforge-scenes-${project.id}`
      );

      const restoredScripts = readSavedScripts(
        `recapforge-scripts-${project.id}`
      );

      const restoredOriginal = readOriginalItems(
        `recapforge-original-script-${project.id}`
      );

      let restoredTranslations: Record<string, string> = {};
      try {
        const savedTranslations = getProjectStorageItem(
          `recapforge-translations-${project.id}`
        );
        const parsedTranslations = savedTranslations ? JSON.parse(savedTranslations) : {};
        if (parsedTranslations && typeof parsedTranslations === 'object' && !Array.isArray(parsedTranslations)) {
          restoredTranslations = Object.entries(parsedTranslations).reduce<Record<string, string>>(
            (valid, [id, text]) => {
              if (typeof id === 'string' && typeof text === 'string') {
                valid[id] = text;
              }
              return valid;
            },
            {}
          );
        }
      } catch {
        console.error('Saved Burmese translations could not be parsed.');
      }
      setImportedTranslations(restoredTranslations);
      setTranslationJson('');

      if (savedScenes) {
        const payload = JSON.parse(savedScenes) as SavedScenePayload;

        const restoredScenes = Array.isArray(payload.scenes)
          ? payload.scenes.filter(
              (scene) =>
                scene &&
                typeof scene.id === 'string' &&
                Number.isFinite(scene.start) &&
                Number.isFinite(scene.end) &&
                scene.end > scene.start
            )
          : [];

        setScenes(restoredScenes);
        setVideoName(
          typeof payload.videoName === 'string'
            ? payload.videoName
            : ''
        );
        setMessage(`${restoredScenes.length} Scenes ကို ရရှိပြီးပါပြီ။`);
      } else {
        setScenes([]);
        setVideoName('');
        setMessage('Original Script ထုတ်ယူတဲ့အခါ Scene တွေကို အလိုအလျောက် ခွဲပေးပါမယ်။');
      }

      setScripts(restoredScripts);
      setOriginalItems(restoredOriginal);
    } catch (error) {
      console.error('Script Studio loading failed:', error);
      setScenes([]);
      setScripts({});
      setOriginalItems([]);
      setImportedTranslations({});
      setMessage('သိမ်းထားတဲ့ Data ကို ဖတ်မရပါ။');
    } finally {
      setLoading(false);
    }
  }, [project?.id]);

  function updateScript(sceneId: string, text: string) {
    setScripts((previous) => ({
      ...previous,
      [sceneId]: text,
    }));
  }

  function persistScripts(nextScripts: Record<string, string>) {
    if (!project || !scriptStorageKey) return;

    const payload: SceneScript[] = validScenes.map((scene) => ({
      sceneId: scene.id,
      text: nextScripts[scene.id] || '',
    }));

    setProjectStorageItem(
      scriptStorageKey,
      JSON.stringify(payload)
    );

    setScripts(nextScripts);
  }

  function saveScripts() {
    if (!project || !scriptStorageKey) {
      setMessage('Project မရှိသေးပါ။');
      return;
    }

    try {
      persistScripts(scripts);
      setMessage(
        'Burmese Script များကို Browser Session မှာ သိမ်းပြီးပါပြီ။'
      );
    } catch (error) {
      console.error('Script save failed:', error);
      setMessage('Script သိမ်းဆည်းရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  async function copyChatGPTTranslationPrompt() {
    if (!originalItems.length) {
      setMessage('ChatGPT Prompt ပြုလုပ်ရန် Original Script မရှိသေးပါ။');
      return;
    }

    const sourceScenes = originalItems.map((item, index) => ({
      id: item.id || String(index + 1),
      originalText: item.text,
      startTime: item.start,
      endTime: item.end,
    }));

    const prompt = [
      'သင်သည် မြန်မာ Movie Recap ဘာသာပြန်ပညာရှင်ဖြစ်သည်။',
      `ရွေးချယ်ထားသော Script Style: ${scriptStyle}`,
      `Voice Tone: ${voiceTone}`,
      'အောက်ပါ Original Script ကို မြန်မာဘာသာဖြင့်သာ ပြန်ဆိုပါ။',
      'မူရင်းစာသား၏ အဓိပ္ပာယ်၊ ဖြစ်ရပ်အစဉ်၊ ဇာတ်ကောင်အမည်နှင့် အချက်အလက်များကို မပြောင်းလဲပါနှင့်။',
      'မူရင်းတွင် မပါသော အဖြစ်အပျက်၊ အကြောင်းအရာ၊ ဆက်ဆံရေး သို့မဟုတ် အသေးစိတ်ကို လုံးဝမဖြည့်စွက်ပါနှင့်။',
      'Original Script ကို ပြန်ရေးခြင်း၊ အကျဉ်းချုပ်ခြင်း၊ ခန့်မှန်းဖြည့်စွက်ခြင်း မလုပ်ပါနှင့်။',
      'Script Style သည် ရေးသားဟန်ကိုသာ သတ်မှတ်ပြီး မူရင်းအချက်အလက်ကို မပြောင်းလဲရပါ။',
      'Movie Recap Style ဆိုလျှင် ရုပ်ရှင်၏ အဓိကဖြစ်ရပ်များကို အစဉ်လိုက် ချိတ်ဆက်၍ တိုတောင်းရှင်းလင်းစွာ ပြောပြပါ။',
      'Story Recap Style ဆိုလျှင် ပုံပြင်တစ်ပုဒ်လို သဘာဝကျကျ ဆက်စပ်ပြောပြပါ၊ သို့သော် မူရင်းတွင် မပါသော အသေးစိတ်ကို မတီထွင်ပါနှင့်။',
      'အဖြေကို {"translations":[{"id":"မူရင်း ID","text":"မြန်မာဘာသာပြန်"}]} ပုံစံရှိ JSON သာ ပြန်ပေးပါ။',
      'ID အစဉ်နှင့် ID တန်ဖိုးများကို မပြောင်းပါနှင့်။ မူရင်းစာသားကို output ထဲတွင် ပြန်မထည့်ပါနှင့်။',
      '',
      'ORIGINAL SCRIPT:',
      JSON.stringify(sourceScenes, null, 2),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(prompt);
      setMessage('ChatGPT ဘာသာပြန် Prompt ကို Copy လုပ်ပြီးပါပြီ။ ChatGPT ထဲ Paste လုပ်ပါ။');
    } catch {
      setMessage('Copy မလုပ်နိုင်ပါ။ Browser Clipboard Permission ကို စစ်ပါ။');
    }
  }

  function importChatGPTTranslations() {
    if (!project || !originalItems.length) {
      setMessage('ဘာသာပြန်ထည့်ရန် Original Script အရင်ထုတ်ယူပါ။');
      return;
    }

    let parsed: unknown;
    try {
      const cleaned = translationJson
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      parsed = JSON.parse(cleaned);
    } catch {
      setMessage('JSON ပုံစံမမှန်ပါ။ ChatGPT ရဲ့ JSON အဖြေတစ်ခုလုံးကို ထည့်ပါ။');
      return;
    }

    const entries = (parsed as { translations?: unknown })?.translations;
    if (!Array.isArray(entries) || entries.length === 0) {
      setMessage('JSON ထဲမှာ translations စာရင်း မတွေ့ပါ။');
      return;
    }

    const expectedIds = new Set(originalItems.map((item) => item.id));
    const next: Record<string, string> = { ...importedTranslations };
    const seenIds = new Set<string>();
    const errors: string[] = [];

    entries.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') {
        errors.push(`အမှတ် ${index + 1}: Translation ပုံစံမမှန်ပါ။`);
        return;
      }
      const item = entry as { id?: unknown; text?: unknown };
      if (typeof item.id !== 'string' || !item.id.trim()) {
        errors.push(`အမှတ် ${index + 1}: ID မရှိပါ။`);
        return;
      }
      if (!expectedIds.has(item.id)) {
        errors.push(`မူရင်းမှာမရှိတဲ့ ID: ${item.id}`);
        return;
      }
      if (seenIds.has(item.id)) {
        errors.push(`ဒီ JSON ထဲမှာ ထပ်နေတဲ့ ID: ${item.id}`);
        return;
      }
      if (typeof item.text !== 'string' || !item.text.trim()) {
        errors.push(`ID ${item.id}: ဘာသာပြန်စာသား မရှိပါ။`);
        return;
      }
      seenIds.add(item.id);
      next[item.id] = item.text;
    });

    if (errors.length) {
      setMessage('Import မလုပ်နိုင်ပါ။ ' + errors.slice(0, 5).join(' | '));
      return;
    }

    try {
      setProjectStorageItem(
        `recapforge-translations-${project.id}`,
        JSON.stringify(next)
      );
      setImportedTranslations(next);
      setTranslationJson('');
      setMessage(`ဘာသာပြန် ${Object.keys(next).length} / ${originalItems.length} ခု သိမ်းပြီးပါပြီ။ ကျန်တဲ့ ID များကို နောက်ထပ် JSON Chunk နဲ့ ဆက်ထည့်နိုင်ပါတယ်။`);
    } catch {
      setMessage('ဘာသာပြန်သိမ်းဆည်းရာမှာ အမှားဖြစ်နေပါတယ်။ Browser Storage ကို စစ်ပါ။');
    }
  }

  function applyTimestampMatchedTranslationsToScenes() {
    if (!project || !validScenes.length || !Object.keys(importedTranslations).length) {
      setMessage('Scene များနှင့် Import လုပ်ထားသော ဘာသာပြန်စာသားများ လိုအပ်ပါတယ်။');
      return;
    }

    const grouped = new Map<string, Array<{ start: number; text: string }>>();
    let skipped = 0;

    for (const original of originalItems) {
      const translated = importedTranslations[original.id];
      if (!translated || typeof original.start !== 'number' ||
          typeof original.end !== 'number' || original.end <= original.start) {
        if (translated) skipped += 1;
        continue;
      }

      // Only map a source line when its complete time range belongs to
      // exactly one detected scene. Never guess by list order or partial overlap.
      const matches = validScenes.filter(
        (scene) => original.start! >= scene.start && original.end! <= scene.end
      );
      if (matches.length !== 1) {
        skipped += 1;
        continue;
      }

      const sceneId = matches[0].id;
      const items = grouped.get(sceneId) || [];
      items.push({ start: original.start, text: translated });
      grouped.set(sceneId, items);
    }

    const nextScripts = { ...scripts };
    let applied = 0;
    let protectedExisting = 0;

    for (const [sceneId, items] of grouped) {
      if ((scripts[sceneId] || '').trim()) {
        protectedExisting += items.length;
        continue;
      }
      nextScripts[sceneId] = items
        .sort((a, b) => a.start - b.start)
        .map((item) => item.text)
        .join('\n');
      applied += items.length;
    }

    if (!applied) {
      setMessage(
        protectedExisting
          ? `မူရင်း Scene Script ရှိပြီးသားဖြစ်လို့ ${protectedExisting} ခုကို မအစားထိုးပါ။ Timestamp အပြည့်အဝကိုက်ညီတဲ့ အသစ်ထည့်စရာ မရှိပါ။`
          : `Timestamp အပြည့်အဝ ကိုက်ညီတဲ့ Scene မတွေ့ပါ။ ${skipped} ခုကို မချိတ်ဆက်ဘဲ ထားခဲ့ပါတယ်။`
      );
      return;
    }

    try {
      persistScripts(nextScripts);
      setMessage(
        `Timestamp အပြည့်အဝကိုက်ညီတဲ့ ဘာသာပြန် ${applied} ခုကို Scene Script ထဲ ထည့်ပြီးပါပြီ။ မကိုက်ညီတဲ့ ${skipped} ခုကို ကျော်ထားပြီး ရှိပြီးသား Script ${protectedExisting} ခုကို မပြောင်းလဲပါ။`
      );
    } catch {
      setMessage('Scene Script သိမ်းဆည်းရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  function saveOriginalItems(items: OriginalScriptItem[]) {
    if (!project || !originalStorageKey) return;

    setProjectStorageItem(
      originalStorageKey,
      JSON.stringify(items)
    );

    setOriginalItems(items);
    setImportedTranslations({});
    removeProjectStorageItem(`recapforge-translations-${project.id}`);
    removeProjectStorageItem(recapStorageKey);
    setGeneratedHookScript('');
    setGeneratedMainStory('');
    setRecapModel('');
  }

  function downloadOriginalScript() {
    if (!originalItems.length) {
      setMessage('Download လုပ်ရန် Original Script မရှိသေးပါ။');
      return;
    }

    const content = originalItems
      .map((item) => {
        const time =
          typeof item.start === 'number'
            ? `[${formatTime(item.start)}] `
            : '';

        return `${time}${item.text}`;
      })
      .join('\n');

    const blob = new Blob(
      [content],
      { type: 'text/plain;charset=utf-8' }
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = `${project?.name || 'original-script'}-original.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
  }

  function reloadScenes() {
    if (!project || !sceneStorageKey) return;

    try {
      const saved = getProjectStorageItem(sceneStorageKey);

      if (!saved) {
        setScenes([]);
        setVideoName('');
        setMessage('သိမ်းထားတဲ့ Scene မတွေ့ပါ။');
        return;
      }

      const payload = JSON.parse(saved) as SavedScenePayload;

      const restored = Array.isArray(payload.scenes)
        ? payload.scenes.filter(
            (scene) =>
              scene &&
              typeof scene.id === 'string' &&
              Number.isFinite(scene.start) &&
              Number.isFinite(scene.end) &&
              scene.end > scene.start
          )
        : [];

      setScenes(restored);
      setVideoName(payload.videoName || '');
      setScripts(readSavedScripts(scriptStorageKey));
      setOriginalItems(
        readOriginalItems(originalStorageKey)
      );

      setMessage(`${restored.length} Scenes ကို ပြန်ဖတ်ပြီးပါပြီ။`);
    } catch (error) {
      console.error('Scene reload failed:', error);
      setMessage('Scene ပြန်ဖတ်ရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  async function generateRecapWithCloudflare() {
    if (!project || !originalItems.length || generatingRecap || extracting) {
      setMessage('Script ထုတ်ရန် Project နဲ့ Original Script ကို အရင်ပြင်ဆင်ပါ။');
      return;
    }

    setGeneratingRecap(true);
    setRecapProgress(5);
    setRecapStage('Original Script ကို AI အတွက် ပြင်ဆင်နေပါတယ်။');
    setMessage('Opening Hook နဲ့ Main Story ကို တစ်ကြိမ်တည်း သီးခြားရေးသားနေပါတယ်။');

    const startedAt = Date.now();
    const progressTimer = window.setInterval(() => {
      const elapsedSeconds = (Date.now() - startedAt) / 1000;
      const estimated = Math.min(90, 20 + Math.floor(70 * (1 - Math.exp(-elapsedSeconds / 55))));
      setRecapProgress((current) => Math.max(current, estimated));
      if (elapsedSeconds < 4) {
        setRecapStage('AI Provider ဆီ Request ပို့နေပါတယ်။');
      } else if (elapsedSeconds < 15) {
        setRecapStage('AI က မူရင်းစာသားနဲ့ ဇာတ်လမ်းအစဉ်ကို ခွဲခြမ်းစိတ်ဖြာနေပါတယ်။');
      } else if (elapsedSeconds < 35) {
        setRecapStage('AI က Opening Hook နဲ့ Main Story ကို သီးခြားရေးသားနေပါတယ်။');
      } else if (elapsedSeconds < 60) {
        setRecapStage('Main Story အပြည့်အစုံနဲ့ မူရင်းအချက်အလက် ကိုက်ညီမှုကို စစ်ဆေးနေပါတယ်။');
      } else {
        setRecapStage('AI တုံ့ပြန်မှုကို စောင့်ဆိုင်းနေပါတယ်။');
      }
    }, 800);

    try {
      setRecapProgress(12);
      const response = await fetch(`${API_URL}/api/ai/generate-recap-script`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          provider: recapProvider,
          originalItems: originalItems.map((item) => ({
            id: item.id,
            text: item.text,
            startSeconds: item.start,
            endSeconds: item.end,
            sourceType: item.sourceType
          })),
          style: scriptStyle,
          voiceTone,
          hookEnabled,
          hookDuration
        }),
        signal: AbortSignal.timeout(6 * 60 * 1000)
      });
      setRecapProgress(92);
      setRecapStage('AI အဖြေကို လက်ခံရရှိပါပြီ။ Hook နဲ့ Main Story ကို စစ်ဆေးနေပါတယ်။');
      const data = await readResponse(response);
      if (!response.ok || data.success !== true) {
        throw new Error(data.error || data.message || `Script ထုတ်ယူမှု မအောင်မြင်ပါ။ HTTP ${response.status}`);
      }
      if (typeof data.mainStory !== 'string' || !data.mainStory.trim()) {
        throw new Error('AI က Main Story အပြည့်အစုံ မပေးနိုင်ပါ။');
      }
      if (hookEnabled && (typeof data.hookScript !== 'string' || !data.hookScript.trim())) {
        throw new Error('AI က Opening Hook ကို သီးခြားမထုတ်ပေးနိုင်ပါ။');
      }
      const nextHookScript = typeof data.hookScript === 'string' ? data.hookScript : '';
      const nextModel = typeof data.model === 'string' ? data.model : '';
      persistRecapDraft(nextHookScript, data.mainStory, nextModel);
      setGeneratedHookScript(nextHookScript);
      setGeneratedMainStory(data.mainStory);
      setRecapModel(nextModel);
      setRecapProgress(100);
      setRecapStage('Opening Hook နဲ့ Main Story ထုတ်ယူမှု ပြီးဆုံးပါပြီ။');
      setMessage(`Hook နဲ့ Main Story ကို သီးခြားထုတ်ပေးပြီးပါပြီ။ ${data.sourceItemCount || originalItems.length} Original Items ကို အသုံးပြုထားပါတယ်။`);
    } catch (error) {
      console.error('AI Hook/Main Story generation failed:', error);
      setRecapStage('Script ထုတ်ယူမှု မအောင်မြင်ပါ။');
      setMessage(error instanceof Error ? error.message : 'Script ထုတ်ယူမှု မအောင်မြင်ပါ။');
    } finally {
      window.clearInterval(progressTimer);
      setGeneratingRecap(false);
    }
  }

  async function extractOriginalScript() {
    if (!project || !video || extracting) {
      setMessage('Project နဲ့ Video ကို အရင်ရွေးချယ်ပါ။');
      return;
    }

    if (!video.file || !(video.file instanceof File)) {
      setMessage('Video File ကို ဖတ်မရပါ။ Video ကို ပြန်ရွေးချယ်ပါ။');
      return;
    }

    if (video.file.size === 0) {
      setMessage('Video ဖိုင်မှာ Data မရှိပါ။');
      return;
    }

    setExtracting(true);
    setExtractionStatus('scene-detection');
    setExtractionProgress(0);
    setExtractionStage('Video Scene များကို အလိုအလျောက် ခွဲခြားနေပါတယ်။');
    setMessage('Video ကို အလိုအလျောက် Scene ခွဲခြားနေပါတယ်။ ခဏစောင့်ပါ။');

    try {
      const detectedScenes = await detectScenesAutomatically(
        video.file,
        video.duration,
        0.22,
        (progress) => {
          const overallProgress = Math.min(20, Math.round(progress * 0.2));
          setExtractionProgress(overallProgress);
          setExtractionStatus(`scene-detection-${progress}%`);
          setExtractionStage(`Scene များကို အလိုအလျောက် ခွဲခြားနေပါတယ်။ ${progress}%`);
          setMessage(`Scene များကို အလိုအလျောက် ခွဲခြားနေပါတယ်။ ${progress}%`);
        }
      );
      setScenes(detectedScenes);
      setVideoName(video.name);
      setProjectStorageItem(
        `recapforge-scenes-${project.id}`,
        JSON.stringify({
          projectId: project.id,
          projectName: project.name,
          videoName: video.name,
          scenes: detectedScenes,
        })
      );

      setExtractionStatus('uploading');
      setExtractionProgress(20);
      setExtractionStage('Scene ခွဲခြားပြီးပါပြီ။ Video ကို AI Server ဆီ ပို့နေပါတယ်။');
      setMessage(`Scene ${detectedScenes.length} ခု အလိုအလျောက် ခွဲပြီးပါပြီ။ Video ကို Backend ဆီ ပို့နေပါတယ်။`);
      const jobId = await uploadVideoForExtraction(video.file, extractionProvider, (percent) => {
        const overallProgress = 20 + Math.round(percent * 0.04);
        setExtractionProgress(Math.min(24, overallProgress));
        setExtractionStatus('uploading');
        setExtractionStage(`Video ကို Server ဆီ ပို့နေပါတယ်။ ${percent}%`);
        setMessage(`Video Upload ${percent}% ပြီးပါပြီ။`);
      });

      setMessage('Cloudflare Whisper နဲ့ Cloudflare OCR က မူရင်းအသံနဲ့ ဖတ်ရှုနိုင်တဲ့ စာသားတွေကို စစ်ဆေးနေပါတယ်။');
      setExtractionStatus('processing');
      setExtractionProgress(24);
      setExtractionStage('Cloudflare Whisper နဲ့ Cloudflare OCR က မူရင်းအသံနဲ့ ဖတ်ရှုနိုင်တဲ့ စာသားတွေကို စစ်ဆေးနေပါတယ်။');

      const items = await pollExtractionJob(
        jobId,
        (status, backendProgress, stage) => {
          const overallProgress = Math.min(99, Math.max(20, 20 + Math.round(backendProgress * 0.8)));
          setExtractionProgress(overallProgress);
          setExtractionStage(stage);
          setExtractionStatus(status);

          if (status === 'uploading') {
            setMessage('Video ကို Cloudflare Extraction အတွက် ပြင်ဆင်နေပါတယ်။');
          } else {
            setMessage(
              'Cloudflare Whisper နဲ့ OCR က ရှင်းလင်းစွာ ကြားရ၊ ဖတ်ရတဲ့ မူရင်းစာသားတွေကို ထုတ်ယူနေပါတယ်။'
            );
          }
        }
      );

      saveOriginalItems(items);

      setMessage(
        `Original Script Extraction ပြီးပါပြီ။ ${items.length} ခု ရရှိပါတယ်။`
      );

      setExtractionStatus('completed');
      setExtractionProgress(100);
      setExtractionStage('Original Script ထုတ်ယူမှု ပြီးဆုံးပါပြီ။');
    } catch (error) {
      console.error('Original Script Extraction failed:', error);

      setExtractionStatus('failed');
      setExtractionStage('ထုတ်ယူမှု မအောင်မြင်ပါ။');

      setMessage(
        error instanceof Error
          ? error.message
          : 'Original Script Extraction မအောင်မြင်ပါ။'
      );
    } finally {
      setExtracting(false);
    }
  }

  if (!project) {
    return (
      <section className="page-placeholder panel">
        <div className="placeholder-icon">
          <BookOpen size={30} />
        </div>
        <h1>Script Studio</h1>
        <p>
          Script Studio အသုံးပြုရန် My Projects ထဲမှာ
          Project တစ်ခုကို အရင်ရွေးချယ်ပါ။
        </p>
      </section>
    );
  }

  return (
    <section className="scene-detector-workspace">
      <div className="panel">
        <div className="section-heading">
          <div>
            <h1>Script Studio</h1>
            <p>
              Original Script ထုတ်ယူခြင်းနှင့် Burmese Script
              သီးခြားစီ စီမံခြင်း။
            </p>
          </div>
          <BookOpen size={26} />
        </div>

        <div className="scene-video-info">
          <Film size={18} />
          <div>
            <strong>{project.name}</strong>
            <span>
              {videoName || video?.name || 'Video မသတ်မှတ်ရသေးပါ။'}
            </span>
          </div>
        </div>

        <div className="panel" style={{ marginTop: '16px' }}>
          <h3>
            <Sparkles size={17} />
            {' '}Original Script Extraction
          </h3>

          <p>
            ရွေးချယ်ထားတဲ့ AI Provider က Video ထဲမှာ ရှင်းလင်းစွာ ကြားရတဲ့
            စကားပြောသံနဲ့ ဖတ်ရှုနိုင်တဲ့ စာသားတွေကိုသာ
            မူရင်းအတိုင်း ထုတ်ယူပေးပါမယ်။
          </p>

          <p className="setting-note">
            မသေချာတဲ့ အသံ၊ မဖတ်ရှုနိုင်တဲ့ စာသားနဲ့
            ခန့်မှန်းထားတဲ့ အကြောင်းအရာတွေကို မထည့်ပါနဲ့။
            Original Script ကို ဘာသာပြန်ခြင်း၊ ပြန်ရေးခြင်း
            မလုပ်ရပါ။
          </p>

          <div className="setting-note" style={{ marginTop: '12px', marginBottom: '12px', padding: '12px', border: '1px solid var(--border-color, #444)', borderRadius: '10px' }}>
            <strong>ORIGINAL SCRIPT AI PROVIDER</strong>
            <div style={{ marginTop: '6px' }}>Cloudflare Workers AI — Locked</div>
            <small>Cloudflare Whisper က အသံကို စာသားပြောင်းပြီး Cloudflare Moondream က ဖတ်ရှုနိုင်တဲ့ Video စာသားကို ထုတ်ယူပါမယ်။ Groq နဲ့ Gemini ကို မခေါ်ပါ။</small>
          </div>

          <button
            className="primary-button"
            onClick={extractOriginalScript}
            disabled={extracting || loading || !video}
            style={{ width: '100%' }}
          >
            <Sparkles size={17} />
            {extracting
              ? 'Original Script ထုတ်ယူနေပါတယ်...'
              : 'Extract Original Script from Video'}
          </button>

          {extracting && (
            <div className="panel" role="status" aria-live="polite" style={{ marginTop: '12px', padding: '14px', border: '1px solid var(--border-color, #444)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                <strong>Original Script ထုတ်ယူမှု</strong>
                <strong style={{ fontSize: '20px', fontVariantNumeric: 'tabular-nums' }}>{extractionProgress}%</strong>
              </div>
              <div
                role="progressbar"
                aria-label="Original Script extraction progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={extractionProgress}
                style={{ width: '100%', height: '12px', borderRadius: '999px', overflow: 'hidden', background: 'var(--border-color, #333)' }}
              >
                <div style={{ width: `${extractionProgress}%`, height: '100%', borderRadius: '999px', background: 'var(--primary-color, #7c5cff)', transition: 'width 300ms ease' }} />
              </div>
              <p className="setting-note" style={{ marginBottom: '4px' }}>{extractionStage || 'AI က စစ်ဆေးနေပါတယ်။'}</p>
              <p className="setting-note" style={{ marginTop: 0 }}>အဆင့်: {extractionStatus || 'processing'}</p>
            </div>
          )}

          {originalItems.length > 0 && (
            <button
              className="primary-button"
              onClick={downloadOriginalScript}
              style={{ width: '100%', marginTop: '10px' }}
            >
              <Download size={17} />
              Download Original Script TXT
            </button>
          )}
        </div>

        <div className="section-heading" style={{ marginTop: '20px' }}>
          <div>
            <h2>Original Script</h2>
            <p>{originalItems.length} Original Text Items</p>
          </div>
        </div>

        {originalItems.length === 0 ? (
          <div className="empty-message">
            <FileText size={28} />
            <p>Original Script မရှိသေးပါ။</p>
            <p>
              အပေါ်က Extract Original Script ကိုနှိပ်ပြီး
              Video ထဲက မူရင်းစာသားတွေကို ထုတ်ယူပါ။
            </p>
          </div>
        ) : (
          <div className="scene-list">
            {originalItems.map((item, index) => (
              <div
                className="panel"
                key={`${item.id}-${index}`}
                style={{ marginBottom: '12px' }}
              >
                <div className="section-heading">
                  <div>
                    <h3>
                      Original Text {String(index + 1).padStart(2, '0')}
                    </h3>
                    <p>
                      <Clock
                        size={14}
                        style={{
                          display: 'inline',
                          verticalAlign: 'middle',
                        }}
                      />
                      {' '}
                      {formatTime(item.start)}
                      {typeof item.end === 'number'
                        ? ` – ${formatTime(item.end)}`
                        : ''}
                    </p>
                  </div>
                  <FileText size={20} />
                </div>

                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    lineHeight: 1.8,
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'var(--input-bg, transparent)',
                    border: '1px solid var(--border-color, #444)',
                  }}
                >
                  {item.text}
                </div>

                {item.sourceType && (
                  <p className="setting-note">
                    Source: {item.sourceType}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="panel" style={{ marginTop: '22px' }}>
          <h3><Sparkles size={17} /> AI Recap Script Generator</h3>
          <p className="setting-note">
            Verified Original Script ကိုသာ အခြေခံပြီး Cloudflare Workers AI ဖြင့် Opening Hook နှင့် Main Story ကို သီးခြားထုတ်ပေးပါမယ်။ Script Generation အတွက် Gemini၊ Groq သို့မဟုတ် OpenRouter ကို မခေါ်ပါ။
          </p>
          <label className="field-label" style={{ display: 'block', marginTop: '12px' }}>SCRIPT GENERATION PROVIDER</label>
          <div style={{ width: '100%', padding: '12px', borderRadius: '10px', background: 'var(--input-bg, transparent)', color: 'inherit', border: '1px solid var(--border-color, #444)' }}>
            Cloudflare Workers AI — Locked
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '12px' }}>
            <div>
              <strong>Opening Hook</strong>
              <p className="setting-note">Main Story မတိုင်ခင် အဖွင့် Hook သီးခြားထုတ်ပေးရန်</p>
            </div>
            <button type="button" className="primary-button" onClick={() => setHookEnabled((value) => !value)}>
              {hookEnabled ? 'Hook ON' : 'Hook OFF'}
            </button>
          </div>
          <label className="field-label" style={{ display: 'block', marginTop: '12px' }}>HOOK DURATION</label>
          <select
            value={hookDuration}
            onChange={(event) => setHookDuration(Number(event.target.value))}
            disabled={!hookEnabled || generatingRecap}
            style={{ width: '100%', padding: '12px', borderRadius: '10px', background: 'var(--input-bg, transparent)', color: 'inherit', border: '1px solid var(--border-color, #444)' }}
          >
            {[5, 8, 10, 12, 15].map((seconds) => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
          </select>
          <p className="setting-note" style={{ marginTop: '12px' }}>
            Script Style: <strong>{scriptStyle}</strong> · Voice Tone: <strong>{voiceTone}</strong>
          </p>
          <button
            className="primary-button"
            type="button"
            onClick={generateRecapWithCloudflare}
            disabled={!originalItems.length || generatingRecap || extracting}
            style={{ width: '100%', marginTop: '12px' }}
          >
            <Sparkles size={17} /> {generatingRecap ? 'AI က Script ရေးနေပါတယ်...' : 'Generate Hook + Main Story'}
          </button>
          {generatingRecap && (
            <div className="panel" role="status" aria-live="polite" style={{ marginTop: '12px', padding: '14px', border: '1px solid var(--border-color, #444)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                <strong>Opening Hook + Main Story</strong>
                <strong style={{ fontSize: '20px', fontVariantNumeric: 'tabular-nums' }}>{recapProgress}%</strong>
              </div>
              <div role="progressbar" aria-label="Hook and Main Story generation estimated progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={recapProgress} style={{ width: '100%', height: '12px', borderRadius: '999px', overflow: 'hidden', background: 'var(--border-color, #333)' }}>
                <div style={{ width: `${recapProgress}%`, height: '100%', borderRadius: '999px', background: 'var(--primary-color, #7c5cff)', transition: 'width 500ms ease' }} />
              </div>
              <p className="setting-note" style={{ marginBottom: '4px' }}>{recapStage}</p>
              <p className="setting-note" style={{ marginTop: 0 }}>ရာခိုင်နှုန်းသည် AI တုံ့ပြန်ချိန်အပေါ် အခြေခံထားသော ခန့်မှန်း Progress ဖြစ်ပြီး အဖြေပြန်ရရှိမှသာ ၁၀၀% ပြည့်ပါမယ်။</p>
            </div>
          )}
          {recapModel && <p className="setting-note">အသုံးပြုထားသော AI Model: {recapModel}</p>}
          <div style={{ marginTop: '16px' }}>
            <h4>Opening Hook Script</h4>
            <textarea
              value={generatedHookScript}
              onChange={(event) => updateHookDraft(event.target.value)}
              disabled={!hookEnabled || generatingRecap}
              rows={5}
              placeholder={hookEnabled ? 'Cloudflare Workers AI ထုတ်ပေးသော Opening Hook ဒီမှာ ပေါ်လာပါမယ်။' : 'Hook ကို OFF လုပ်ထားပါတယ်။'}
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px', borderRadius: '10px', background: 'var(--input-bg, transparent)', color: 'inherit', border: '1px solid var(--border-color, #444)', font: 'inherit', lineHeight: 1.7 }}
            />
            <button
              className="primary-button"
              type="button"
              disabled={!generatedHookScript.trim() || !hookEnabled}
              onClick={() => void navigator.clipboard.writeText(generatedHookScript).then(() => setMessage('Opening Hook ကို Copy လုပ်ပြီးပါပြီ။')).catch(() => setMessage('Copy မလုပ်နိုင်ပါ။ စာသားကို ကိုယ်တိုင်ရွေးချယ်ပါ။'))}
              style={{ marginTop: '8px' }}
            >Copy Opening Hook</button>
          </div>
          <div style={{ marginTop: '16px' }}>
            <h4>Main Story Script</h4>
            <textarea
              value={generatedMainStory}
              onChange={(event) => updateMainStoryDraft(event.target.value)}
              disabled={generatingRecap}
              rows={12}
              placeholder="Cloudflare Workers AI ထုတ်ပေးသော Main Story ဒီမှာ ပေါ်လာပါမယ်။"
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px', borderRadius: '10px', background: 'var(--input-bg, transparent)', color: 'inherit', border: '1px solid var(--border-color, #444)', font: 'inherit', lineHeight: 1.7 }}
            />
            <button
              className="primary-button"
              type="button"
              disabled={!generatedMainStory.trim()}
              onClick={() => void navigator.clipboard.writeText(generatedMainStory).then(() => setMessage('Main Story ကို Copy လုပ်ပြီးပါပြီ။')).catch(() => setMessage('Copy မလုပ်နိုင်ပါ။ စာသားကို ကိုယ်တိုင်ရွေးချယ်ပါ။'))}
              style={{ marginTop: '8px' }}
            >Copy Main Story</button>
          </div>
        </div>

        <div className="panel" style={{ marginTop: '22px' }}>
          <h3>
            <Sparkles size={17} />
            {' '}Burmese Script Settings
          </h3>

          <p>Script Style: <strong>{scriptStyle}</strong></p>
          <p>Voice Tone: <strong>{voiceTone}</strong></p>

          <p className="setting-note">
            Hook နဲ့ Main Story ပြီးသွားရင် Burmese Translation ကို
            ဒီနေရာမှာ သီးခြား Import လုပ်ပါ။ Cloudflare Script Generation
            က Burmese Translation ကို အလိုအလျောက် မထုတ်ပေးပါ။
          </p>

          <button
            className="primary-button"
            type="button"
            onClick={copyChatGPTTranslationPrompt}
            disabled={originalItems.length === 0}
            style={{ width: '100%', marginTop: '12px' }}
          >
            <Sparkles size={17} />
            Copy ChatGPT Translation Prompt
          </button>
        </div>

        <div className="panel" style={{ marginTop: '16px' }}>
          <h3>Import ChatGPT Burmese JSON</h3>
          <p className="setting-note">
            ChatGPT က ပြန်ပေးတဲ့ {"{"}translations: [...]{"}"} JSON ကို ဒီမှာ Paste လုပ်ပြီး Import နှိပ်ပါ။
            Chunk တစ်ခုချင်း Import လုပ်နိုင်ပါတယ်။ မူရင်း ID မဟုတ်တာ၊ ID ထပ်တာနဲ့ စာသားဗလာဖြစ်တာကိုသာ ပယ်ချပါမယ်။
          </p>
          <textarea
            value={translationJson}
            onChange={(event) => setTranslationJson(event.target.value)}
            placeholder={'{"translations":[{"id":"original-1","text":"မြန်မာဘာသာပြန်"}]}'}
            rows={7}
            spellCheck={false}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '12px',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #444)',
              background: 'var(--input-bg, transparent)',
              color: 'inherit',
              font: 'inherit',
              lineHeight: 1.6,
            }}
          />
          <button
            className="primary-button"
            type="button"
            onClick={importChatGPTTranslations}
            disabled={!originalItems.length || !translationJson.trim() || extracting}
            style={{ width: '100%', marginTop: '10px' }}
          >
            Import Burmese Translations
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={applyTimestampMatchedTranslationsToScenes}
            disabled={!Object.keys(importedTranslations).length || !validScenes.length || extracting}
            style={{ width: '100%', marginTop: '10px' }}
          >
            Apply timestamp-matched translations to Scene Scripts
          </button>
          <p className="setting-note">
            Original Script စာသားတစ်ကြောင်းလုံး၏ Timestamp ကို Scene တစ်ခုတည်းအတွင်း အပြည့်အဝပါဝင်မှသာ ချိတ်ဆက်ပါမယ်။ အစဉ်လိုက်မခန့်မှန်းဘဲ ရှိပြီးသား Script ကိုလည်း မအစားထိုးပါ။
          </p>
          <p className="setting-note">
            {Object.keys(importedTranslations).length} / {originalItems.length} ဘာသာပြန်စာသား သိမ်းထားသည်။
            Original Script ကို မပြောင်းလဲပါ။
          </p>
          {Object.keys(importedTranslations).length > 0 && (
            <div className="scene-list">
              {originalItems.filter((item) => importedTranslations[item.id]).map((item) => (
                <div className="panel" key={item.id} style={{ marginBottom: '10px' }}>
                  <strong>Original ID: {item.id}</strong>
                  <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
                    {importedTranslations[item.id]}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="section-heading" style={{ marginTop: '20px' }}>
          <div>
            <h2>Burmese Scene Scripts</h2>
            <p>{validScenes.length} Scenes</p>
          </div>

          <button
            className="primary-button"
            onClick={reloadScenes}
            disabled={loading || extracting}
          >
            <RefreshCw size={17} />
            Reload Scenes
          </button>
        </div>

        {loading ? (
          <div className="empty-message">
            <RefreshCw size={28} />
            <p>Scene များကို ဖတ်နေပါတယ်။</p>
          </div>
        ) : validScenes.length === 0 ? (
          <div className="empty-message">
            <Film size={28} />
            <p>Scene များ မရှိသေးပါ။</p>
            <p>
              Scene Detector ကိုဖွင့်ပြီး Auto Detect Scenes
              လုပ်ကာ Save Scenes ကိုနှိပ်ပါ။
            </p>
          </div>
        ) : (
          <>
            <div className="scene-list">
              {validScenes.map((scene, index) => (
                <div
                  className="panel"
                  key={scene.id}
                  style={{ marginBottom: '14px' }}
                >
                  <div className="section-heading">
                    <div>
                      <h3>
                        Scene {String(index + 1).padStart(2, '0')}
                      </h3>
                      <p>
                        <Clock
                          size={14}
                          style={{
                            display: 'inline',
                            verticalAlign: 'middle',
                          }}
                        />
                        {' '}
                        {formatTime(scene.start)} – {formatTime(scene.end)}
                      </p>
                    </div>
                    <FileText size={20} />
                  </div>

                  <textarea
                    value={scripts[scene.id] || ''}
                    onChange={(event) =>
                      updateScript(scene.id, event.target.value)
                    }
                    placeholder={`Scene ${index + 1} အတွက် ChatGPT ဘာသာပြန်ထားတဲ့ မြန်မာ Script ကို ထည့်ပါ...`}
                    rows={5}
                    disabled={extracting}
                    style={{
                      width: '100%',
                      resize: 'vertical',
                      boxSizing: 'border-box',
                      padding: '12px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color, #444)',
                      background: 'var(--input-bg, transparent)',
                      color: 'inherit',
                      font: 'inherit',
                      lineHeight: 1.7,
                    }}
                  />

                  <p className="setting-note">
                    {(scripts[scene.id] || '').length} Characters
                  </p>
                </div>
              ))}
            </div>

            <button
              className="primary-button"
              onClick={saveScripts}
              disabled={extracting}
              style={{ width: '100%' }}
            >
              <Save size={17} />
              Save All Burmese Scripts
            </button>
          </>
        )}

        {message && (
          <p className="setting-note" role="status">
            {message}
          </p>
        )}

        <p className="setting-note">
          <AlertCircle size={15} />
          {' '}Original Script နဲ့ Burmese Script ကို
          Browser Session ထဲမှာ သီးခြားသိမ်းထားပါတယ်။
        </p>
      </div>
    </section>
  );
}
