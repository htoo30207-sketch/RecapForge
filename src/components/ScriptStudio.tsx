
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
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
import { getProjectStorageItem, getPersistentProjectStorageItem, setProjectStorageItem, removeProjectStorageItem } from '../utils/projectStorage';

interface ImportedBurmeseScene {
  id: string;
  start: number;
  end: number;
  text: string;
}

interface ScriptStudioProps {
  project: RecapProject | null;
  autoStartExtraction?: boolean;
  video: ImportedVideo | null;
  scriptStyle: string;
  voiceTone: string;
  onImportedTranslationsChange?: (scenes: ImportedBurmeseScene[]) => void;
  onWorkflowStatusChange?: (status: {
    originalScriptReady: boolean;
    hookReady: boolean;
    hookText: string;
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
  autoStartExtraction = false,
}: ScriptStudioProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [videoName, setVideoName] = useState('');
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [originalItems, setOriginalItems] = useState<OriginalScriptItem[]>([]);
  const [importedTranslations, setImportedTranslations] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [projectDataReady, setProjectDataReady] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] = useState(0);
  const autoStartedProjectRef = useRef<string | null>(null);
  const autoTranslationStartedProjectRef = useRef<string | null>(null);
  const [extractionStatus, setExtractionStatus] = useState('');
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionStage, setExtractionStage] = useState('');
  const [generatedHookScript, setGeneratedHookScript] = useState('');
  const [translationJson, setTranslationJson] = useState('');
  const [hookGenerating, setHookGenerating] = useState(false);
  const hookGenerationStartedProjectRef = useRef<string | null>(null);
  const extractionProvider = 'cloudflare';

  useEffect(() => {
    onWorkflowStatusChange?.({
      originalScriptReady: originalItems.length > 0,
      hookReady: Boolean(generatedHookScript.trim()),
      hookText: generatedHookScript,
      mainStoryReady: true,
      extracting,
      generatingRecap: hookGenerating,
    });
  }, [onWorkflowStatusChange, originalItems.length, generatedHookScript, extracting, hookGenerating]);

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
      return;
    }
    try {
      const saved = getProjectStorageItem(recapStorageKey);
      const parsed = saved ? JSON.parse(saved) : null;
      setGeneratedHookScript(typeof parsed?.hookScript === 'string' ? parsed.hookScript : '');
    } catch (error) {
      console.warn('Saved Hook could not be restored:', error);
      setGeneratedHookScript('');
    }
  }, [project?.id, recapStorageKey]);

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
      setProjectDataReady(true);
      setScenes([]);
      setScripts({});
      setOriginalItems([]);
      setImportedTranslations({});
      setVideoName('');
      setMessage('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setProjectDataReady(false);

    void (async () => {
      try {
        const projectId = project.id;
        const [savedScenes, savedScripts, savedOriginal, savedTranslations, savedHook] = await Promise.all([
          getPersistentProjectStorageItem(`recapforge-scenes-${projectId}`),
          getPersistentProjectStorageItem(`recapforge-scripts-${projectId}`),
          getPersistentProjectStorageItem(`recapforge-original-script-${projectId}`),
          getPersistentProjectStorageItem(`recapforge-translations-${projectId}`),
          getPersistentProjectStorageItem(`recapforge-recap-script-${projectId}`)
        ]);
        if (cancelled) return;

        const restoredScripts: Record<string, string> = {};
        try {
          const parsed = savedScripts ? JSON.parse(savedScripts) : [];
          if (Array.isArray(parsed)) parsed.forEach((item: SceneScript) => {
            if (item && typeof item.sceneId === 'string' && typeof item.text === 'string') restoredScripts[item.sceneId] = item.text;
          });
        } catch { console.warn('Saved scene scripts could not be parsed.'); }

        let restoredOriginal: OriginalScriptItem[] = [];
        try {
          const parsed = savedOriginal ? JSON.parse(savedOriginal) : [];
          if (Array.isArray(parsed)) restoredOriginal = parsed.filter((item) =>
            item && typeof item.id === 'string' && typeof item.text === 'string');
        } catch { console.warn('Saved original script could not be parsed.'); }

        let restoredTranslations: Record<string, string> = {};
        try {
          const parsed = savedTranslations ? JSON.parse(savedTranslations) : {};
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            restoredTranslations = Object.entries(parsed).reduce<Record<string, string>>((valid, [id, value]) => {
              if (typeof value === 'string') valid[id] = value;
              return valid;
            }, {});
          }
        } catch { console.warn('Saved Burmese translations could not be parsed.'); }

        let restoredScenes: SceneItem[] = [];
        let restoredVideoName = '';
        try {
          const parsed = savedScenes ? JSON.parse(savedScenes) as SavedScenePayload : null;
          if (parsed && Array.isArray(parsed.scenes)) {
            restoredScenes = parsed.scenes.filter((scene) =>
              scene && typeof scene.id === 'string' &&
              Number.isFinite(scene.start) && Number.isFinite(scene.end) && scene.end > scene.start);
            restoredVideoName = typeof parsed.videoName === 'string' ? parsed.videoName : '';
          }
        } catch { console.warn('Saved scenes could not be parsed.'); }

        let restoredHook = '';
        try {
          const parsed = savedHook ? JSON.parse(savedHook) : null;
          restoredHook = typeof parsed?.hookScript === 'string' ? parsed.hookScript : '';
        } catch { console.warn('Saved Opening Hook could not be parsed.'); }

        if (cancelled) return;
        setScenes(restoredScenes);
        setVideoName(restoredVideoName);
        setScripts(restoredScripts);
        setOriginalItems(restoredOriginal);
        setImportedTranslations(restoredTranslations);
        setGeneratedHookScript(restoredHook);
        setMessage(`Backup မှ Scene ${restoredScenes.length} ခု၊ Original Script ${restoredOriginal.length} ခု၊ Translation ${Object.keys(restoredTranslations).length} ခု နှင့် Hook ${restoredHook ? 'ရှိ' : 'မရှိ'} ကို ပြန်ဖတ်ပြီးပါပြီ။`);
      } catch (error) {
        console.error('Script Studio restore failed:', error);
        if (!cancelled) setMessage('သိမ်းထားတဲ့ Data ကို ပြန်ဖတ်ရာမှာ အမှားဖြစ်နေပါတယ်။');
      } finally {
        if (!cancelled) {
          setLoading(false);
          setProjectDataReady(true);
        }
      }
    })();

    return () => { cancelled = true; };
  }, [project?.id]);

  useEffect(() => {
    if (
      !autoStartExtraction ||
      !project ||
      !video?.file ||
      !projectDataReady ||
      loading ||
      extracting ||
      originalItems.length > 0 ||
      autoStartedProjectRef.current === project.id
    ) {
      return;
    }

    autoStartedProjectRef.current = project.id;
    void extractOriginalScript();
  }, [autoStartExtraction, project?.id, video?.file, projectDataReady, loading, extracting, originalItems.length]);

  useEffect(() => {
    if (
      !project ||
      !projectDataReady ||
      loading ||
      translating ||
      !originalItems.length ||
      autoTranslationStartedProjectRef.current === project.id
    ) {
      return;
    }

    let saved: Record<string, string> = {};
    try {
      const raw = getProjectStorageItem(`recapforge-translations-${project.id}`);
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        saved = parsed as Record<string, string>;
      }
    } catch {
      saved = {};
    }
    const hasMissing = originalItems.some((item) => !(
      typeof saved[item.id] === 'string' && saved[item.id].trim()
    ));
    if (!hasMissing) {
      setImportedTranslations(saved);
      applyTranslationsToSceneScripts(saved);
      if (originalItems.length && !generatedHookScript.trim()) {
        void generateOpeningHookAutomatically(originalItems, saved).catch((error) => {
          console.error('Automatic Opening Hook retry failed:', error);
          setMessage(error instanceof Error ? error.message : 'Opening Hook ထုတ်လုပ်မှု မအောင်မြင်ပါ။');
        });
      }
      return;
    }

    autoTranslationStartedProjectRef.current = project.id;
    void translateOriginalScriptAutomatically(originalItems).catch((error) => {
      console.error('Automatic Burmese translation retry failed:', error);
    });
  }, [project?.id, projectDataReady, loading, translating, originalItems, generatedHookScript, validScenes.length]);

  function updateScript(sceneId: string, text: string) {
    try { persistScripts({ ...scripts, [sceneId]: text }); } catch (error) { console.error('Scene autosave failed:', error); }
  }

  function persistScripts(nextScripts: Record<string, string>, sourceScenes: SceneItem[] = validScenes) {
    if (!project || !scriptStorageKey) return;

    const payload: SceneScript[] = sourceScenes.map((scene) => ({
      sceneId: scene.id,
      text: nextScripts[scene.id] || '',
    }));

    setProjectStorageItem(
      scriptStorageKey,
      JSON.stringify(payload)
    );

    setScripts(nextScripts);
  }

  function applyTranslationsToSceneScripts(translations: Record<string, string>, sourceScenes: SceneItem[] = validScenes, sourceItems: OriginalScriptItem[] = originalItems) {
    if (!project || !sourceScenes.length) return { applied: 0, skipped: sourceItems.length };
    const grouped = new Map<string, Array<{ start: number; text: string }>>();
    let skipped = 0;
    for (const original of sourceItems) {
      const translated = translations[original.id];
      if (!translated?.trim() || typeof original.start !== 'number' || !Number.isFinite(original.start)) { if (translated) skipped += 1; continue; }
      // Use the verified start timestamp as the anchor. A line may cross a scene boundary; keep it whole in the scene where it begins.
      const matches = sourceScenes.filter(scene => original.start! >= scene.start && original.start! < scene.end);
      if (matches.length !== 1) { skipped += 1; continue; }
      const entries = grouped.get(matches[0].id) || []; entries.push({ start: original.start, text: translated.trim() }); grouped.set(matches[0].id, entries);
    }
    const nextScripts = { ...scripts }; let applied = 0;
    for (const [sceneId, entries] of grouped) {
      const existing = (nextScripts[sceneId] || '').split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
      const known = new Set(existing);
      const additions = entries.sort((x,y) => x.start-y.start).map(entry => entry.text).filter(line => {
        if (known.has(line)) return false;
        known.add(line);
        return true;
      });
      if (!additions.length) continue;
      nextScripts[sceneId] = [...existing, ...additions].join('\n');
      applied += additions.length;
    }
    if (applied) persistScripts(nextScripts, sourceScenes);
    return { applied, skipped };
  }

  async function generateOpeningHookAutomatically(items: OriginalScriptItem[], translations: Record<string, string>) {
    // The ref is the synchronous lock. Do not use React state here: after a re-extraction,
    // setGeneratedHookScript('') is not visible until the next render and can suppress the new Hook.
    if (!project || !recapStorageKey || hookGenerationStartedProjectRef.current === project.id) return;
    try { const cached = getProjectStorageItem(recapStorageKey); const parsed = cached ? JSON.parse(cached) : null; if (typeof parsed?.hookScript === 'string' && parsed.hookScript.trim()) { setGeneratedHookScript(parsed.hookScript); return; } } catch { /* regenerate if cached hook is unreadable */ }
    const translatedItems = items.filter(item => translations[item.id]?.trim()).map(item => ({ id: item.id, text: translations[item.id] }));
    if (!translatedItems.length) return;
    hookGenerationStartedProjectRef.current = project.id; setHookGenerating(true);
    try {
      const response = await fetch(`${API_URL}/api/ai/generate-opening-hook`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ items: translatedItems, scriptStyle, voiceTone, hookDuration: 10 }), signal: AbortSignal.timeout(180000) });
      const payload = await readResponse(response);
      if (!response.ok || payload.success !== true || typeof payload.hookScript !== 'string' || !payload.hookScript.trim()) throw new Error(payload.error || `Opening Hook ထုတ်လုပ်မှု မအောင်မြင်ပါ။ HTTP ${response.status}`);
      const hook = payload.hookScript.trim(); setProjectStorageItem(recapStorageKey, JSON.stringify({ hookScript: hook, provider: 'cloudflare-workers-ai' })); setGeneratedHookScript(hook); setMessage('Opening Hook ကို အလိုအလျောက် ထုတ်လုပ်ပြီး သိမ်းပြီးပါပြီ။');
    } catch (error) { hookGenerationStartedProjectRef.current = null; throw error; } finally { setHookGenerating(false); }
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

  function downloadChatGPTTranslationPack() {
    if (!originalItems.length) {
      setMessage('ChatGPT အတွက် ထုတ်ယူရန် Original Script မရှိသေးပါ။');
      return;
    }
    const payload = {
      project: project?.name || 'RecapForge',
      scriptStyle,
      voiceTone,
      originalItems: originalItems.map((item) => ({
        id: item.id,
        start: item.start ?? null,
        end: item.end ?? null,
        originalText: item.text,
      })),
      requiredOutput: {
        translations: [{ id: 'မူရင်း ID အတိုင်း', text: 'မြန်မာဘာသာပြန်' }],
        openingHook: { text: 'မြန်မာဘာသာဖြင့် သီးခြား Opening Hook' },
      },
    };
    const prompt = [
      'သင်သည် မြန်မာ Movie Recap ဘာသာပြန်ပညာရှင်ဖြစ်သည်။',
      'အောက်ပါ Original Script ကို သဘာဝကျသော မြန်မာစကားပြောဟန်ဖြင့် တိကျစွာ ဘာသာပြန်ပါ။',
      'အဓိပ္ပာယ်၊ ဖြစ်ရပ်အစဉ်၊ အမည်၊ အရေအတွက်၊ အငြင်း၊ အကြောင်းရင်းနှင့် ရလဒ်ကို မပြောင်းပါနှင့်။ မူရင်းတွင်မပါသော အချက်အလက် မတီထွင်ပါနှင့်။',
      'ID၊ အစဉ်၊ Timestamp များကို မပြောင်းပါနှင့်။ Original Script စာသားကို မပြင်ပါနှင့်။',
      'မြန်မာစကားပြောဟန် SOV ဖြင့် ရေးပါ။ စာပေဆန်သော သည်၊ ၏၊ ၍ အသုံးများကို ရှောင်ပါ။',
      'မြန်မာစာသားသာ အသုံးပြုပါ။ ASCII အင်္ဂလိပ်အက္ခရာနှင့် ASCII ဂဏန်း မသုံးပါနှင့်။',
      'Opening Hook ကို Main Story ဘာသာပြန်များနှင့် သီးခြားထုတ်ပါ။ မူရင်းအချက်အလက်ကိုသာ အသုံးပြုပြီး စိတ်ဝင်စားဖွယ် အဖွင့်စာသား ၁-၂ ကြောင်းရေးပါ။',
      'အဖြေကို JSON သာ ပြန်ပေးပါ။ Markdown code fence မထည့်ပါနှင့်။',
      'JSON ပုံစံမှာ {"translations":[{"id":"မူရင်း ID","text":"မြန်မာဘာသာပြန်"}],"openingHook":{"text":"မြန်မာ Opening Hook"}} ဖြစ်ရမည်။',
      'translations ထဲတွင် မူရင်း ID တစ်ခုစီအတွက် တစ်ခုစီပါရမည်။ မူရင်း ID အစဉ်အတိုင်းထားပါ။ openingHook ကို translations ထဲ မထည့်ပါနှင့်။',
      '',
      'SOURCE DATA:',
      JSON.stringify(payload, null, 2),
    ].join('\n');
    const blob = new Blob([prompt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${project?.name || 'recapforge'}-chatgpt-translation-prompt.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setMessage('ChatGPT Translation Prompt ကို Download လုပ်ပြီးပါပြီ။');
  }

  function importChatGPTTranslations() {
    if (!project || !originalItems.length) {
      setMessage('အရင်ဆုံး Original Script ထုတ်ယူပါ။');
      return;
    }
    let parsed: any;
    try {
      const raw = translationJson.trim().replace(/^\uFEFF/u, '').replace(/^\s*```(?:json)?\s*/iu, '').replace(/\s*```\s*$/u, '');
      parsed = JSON.parse(raw);
    } catch {
      setMessage('JSON ဖတ်မရပါ။ ChatGPT မှ JSON အပြည့်အစုံကို ပြန်ကူးထည့်ပါ။');
      return;
    }
    if (!parsed || !Array.isArray(parsed.translations) || parsed.translations.length === 0) {
      setMessage('translations စာရင်း မတွေ့ပါ။ ChatGPT JSON ပုံစံကို စစ်ဆေးပါ။');
      return;
    }
    const validIds = new Set(originalItems.map((item) => item.id));
    const next = { ...importedTranslations };
    const seen = new Set<string>();
    for (const entry of parsed.translations) {
      if (!entry || typeof entry.id !== 'string' || !validIds.has(entry.id) ||
          seen.has(entry.id) || typeof entry.text !== 'string' || !entry.text.trim()) {
        setMessage('JSON ထဲမှာ မသိသော ID၊ ID ထပ်နေခြင်း သို့မဟုတ် ဘာသာပြန်စာသားဗလာ ပါနေပါတယ်။ မသိမ်းထားပါ။');
        return;
      }
      seen.add(entry.id);
      next[entry.id] = entry.text.trim();
    }
    const hookText = parsed.openingHook?.text;
    if (parsed.openingHook !== undefined &&
        (typeof hookText !== 'string' || !hookText.trim())) {
      setMessage('openingHook.text မမှန်ပါ။ Hook စာသားကို စစ်ဆေးပါ။');
      return;
    }
    setProjectStorageItem(`recapforge-translations-${project.id}`, JSON.stringify(next));
    setImportedTranslations(next);
    const mapped = applyTranslationsToSceneScripts(next, validScenes, originalItems);
    if (typeof hookText === 'string' && hookText.trim()) {
      setProjectStorageItem(recapStorageKey, JSON.stringify({ hookScript: hookText.trim(), provider: 'chatgpt-import' }));
      setGeneratedHookScript(hookText.trim());
    }
    setTranslationJson('');
    setMessage(`ChatGPT ဘာသာပြန် ${seen.size} ခု Import လုပ်ပြီးပါပြီ။ Scene ထဲ ${mapped.applied} ခု ထည့်သိမ်းပြီးပါပြီ.${typeof hookText === 'string' && hookText.trim() ? ' Opening Hook ကိုလည်း သီးခြားသိမ်းပြီးပါပြီ။' : ''}`);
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

  async function translateOriginalScriptAutomatically(items: OriginalScriptItem[], detectedScenes: SceneItem[] = validScenes) {
    if (!project || !items.length || translating) return;
    autoTranslationStartedProjectRef.current = project.id;
    setTranslating(true);
    setTranslationProgress(0);
    setMessage('Original Script ပြီးပါပြီ။ မြန်မာဘာသာသို့ အလိုအလျောက် ပြန်ဆိုနေပါတယ်။');

    let savedTranslations: Record<string, string> = {};
    try {
      const saved = getProjectStorageItem(`recapforge-translations-${project.id}`);
      const parsed = saved ? JSON.parse(saved) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        savedTranslations = Object.entries(parsed).reduce<Record<string, string>>((valid, [id, value]) => {
          if (typeof value === 'string' && value.trim()) valid[id] = value;
          return valid;
        }, {});
      }
    } catch {
      savedTranslations = {};
    }
    const next: Record<string, string> = { ...savedTranslations };
    const pendingItems = items.filter((item) => !next[item.id]);
    if (!pendingItems.length) {
      setImportedTranslations(next); setTranslationProgress(100);
      const mapped = applyTranslationsToSceneScripts(next, detectedScenes, items);
      setMessage(`ဘာသာပြန်ပြီးပါပြီ။ Scene ထဲ ${mapped.applied} ခု အလိုအလျောက် သိမ်းပြီးပါပြီ။`);
      await generateOpeningHookAutomatically(items, next); return;
    }

    const batchSize = 4;
    const totalBatches = Math.ceil(pendingItems.length / batchSize);

    try {
      for (let offset = 0; offset < pendingItems.length; offset += batchSize) {
        const batch = pendingItems.slice(offset, offset + batchSize);
        const response = await fetch(`${API_URL}/api/ai/translate-original-script`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            items: batch.map((item) => ({ id: item.id, text: item.text })),
            scriptStyle,
            voiceTone,
          }),
          signal: AbortSignal.timeout(210000),
        });
        const payload = await readResponse(response);
        if (!response.ok || payload.success !== true || !Array.isArray(payload.translations)) {
          throw new Error(payload.error || `ဘာသာပြန် API မအောင်မြင်ပါ။ HTTP ${response.status}`);
        }

        const expectedIds = batch.map((item) => item.id);
        const translated = payload.translations as Array<{ id?: unknown; text?: unknown }>;
        if (
          translated.length !== expectedIds.length ||
          translated.some((entry, index) =>
            entry?.id !== expectedIds[index] ||
            typeof entry?.text !== 'string' ||
            !entry.text.trim()
          )
        ) {
          throw new Error('AI ဘာသာပြန်အဖြေမှာ ID မကိုက်ညီပါ။ ဒီအပိုင်းကို မသိမ်းထားပါ။');
        }

        translated.forEach((entry) => {
          next[entry.id as string] = (entry.text as string).trim();
        });
        setProjectStorageItem(`recapforge-translations-${project.id}`, JSON.stringify(next));
        const completed = Math.min(totalBatches, Math.floor(offset / batchSize) + 1);
        setTranslationProgress(Math.round((completed / totalBatches) * 100));
        setMessage(`မြန်မာဘာသာပြန်နေပါတယ်။ ${Math.min(Object.keys(next).length, items.length)} / ${items.length} ခု ပြီးပါပြီ။`);
      }

      setImportedTranslations(next);
      const mapped = applyTranslationsToSceneScripts(next, detectedScenes, items);
      setMessage(`အလိုအလျောက်ဘာသာပြန်ပြီးပါပြီ။ ${Object.keys(next).length} / ${items.length} ခု၊ Scene ထဲ ${mapped.applied} ခု သိမ်းပြီးပါပြီ။`);
      await generateOpeningHookAutomatically(items, next);
    } catch (error) {
      setImportedTranslations(next);
      setMessage(
        (error instanceof Error ? error.message : 'အလိုအလျောက်ဘာသာပြန်မှု မအောင်မြင်ပါ။') +
        ` ပြီးစီးထားသော ${Object.keys(next).length} ခုကို သိမ်းထားပြီး ကျန်တာကို ပြန်စနိုင်ပါတယ်။`
      );
      throw error;
    } finally {
      setTranslating(false);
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
      let detectedScenes: SceneItem[];
      try {
        detectedScenes = await detectScenesAutomatically(
          video.previewUrl || video.file,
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
      } catch (sceneError) {
        // Preview decoding must never block server-side Original Script extraction.
        const fallbackDuration = Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : 0;
        if (!fallbackDuration) throw sceneError;
        detectedScenes = [{
          id: `auto-full-${project.id}`,
          start: 0,
          end: fallbackDuration,
        }];
        setExtractionProgress(20);
        setExtractionStatus('scene-detection-fallback');
        setExtractionStage('Video Preview မဖွင့်နိုင်သဖြင့် Full Video Scene တစ်ခုအဖြစ် အလိုအလျောက် သိမ်းပြီး Extraction ဆက်လုပ်နေပါတယ်။');
        setMessage('Video Preview မဖွင့်နိုင်သော်လည်း Original Script Extraction ကို ဆက်လုပ်နေပါတယ်။');
        console.warn('Automatic scene detection used full-video fallback:', sceneError);
      }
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

      setMessage('Fast Extraction: Whisper နဲ့ OCR ကို တစ်ပြိုင်နက် လုပ်ဆောင်နေပါတယ်။');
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
              'Fast Extraction က ရှင်းလင်းစွာ ကြားရ၊ ဖတ်ရတဲ့ မူရင်းစာသားတွေကို ထုတ်ယူနေပါတယ်။'
            );
          }
        }
      );

      saveOriginalItems(items);
      setExtractionStatus('completed');
      setExtractionProgress(100);
      setExtractionStage('Original Script ထုတ်ယူမှု ပြီးဆုံးပါပြီ။');

      await translateOriginalScriptAutomatically(items, detectedScenes);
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
            <div style={{ marginTop: '6px' }}>Cloudflare Workers AI — Fast Extraction</div>
            <small>Fast Mode: Whisper အသံစာသားထုတ်ယူမှုနဲ့ Moondream OCR ကို အပိုင်းလိုက် တစ်ပြိုင်နက်လုပ်ဆောင်ပါမယ်။ မူရင်း Timestamp နဲ့ ရှင်းလင်းမှုစစ်ဆေးချက်တွေကို မပြောင်းပါ။</small>
          </div>

          <button
            className="primary-button"
            onClick={extractOriginalScript}
            disabled={extracting || loading || !video}
            style={{ width: '100%' }}
          >
            <Sparkles size={17} />
            {extracting
              ? 'Fast Extraction လုပ်ဆောင်နေပါတယ်...'
              : 'Fast Extract Original Script from Video'}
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
          <h3><Sparkles size={17} /> Opening Hook — Automatic</h3>
          {hookGenerating ? <p className="setting-note">Cloudflare AI က Opening Hook ကို ထုတ်လုပ်နေပါတယ်...</p> :
            generatedHookScript.trim() ? <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{generatedHookScript}</p> :
            <p className="setting-note">ဘာသာပြန်ပြီးတာနဲ့ Hook ကို အလိုအလျောက် ထုတ်လုပ်ပြီး Project ထဲ သိမ်းပါမယ်။</p>}
        </div>

        <div className="panel" style={{ marginTop: '22px' }}>
          <h3>
            <Sparkles size={17} />
            {' '}Burmese Script Settings
          </h3>

          <p>Script Style: <strong>{scriptStyle}</strong></p>
          <p>Voice Tone: <strong>{voiceTone}</strong></p>

          <p className="setting-note">ChatGPT API ကို အဓိကအသုံးပြုပြီး Original Script ကို မြန်မာဘာသာပြန်ကာ Timestamp အလိုက် Scene ထဲ အလိုအလျောက် ထည့်သိမ်းပါမယ်။ API Key မရှိသေးလျှင် လက်ရှိ Cloudflare AI ကို fallback အဖြစ် ဆက်သုံးပါမယ်။</p>

          {translating && (
            <div className="setting-note" role="status" aria-live="polite" style={{ marginTop: '12px', padding: '12px', border: '1px solid var(--border-color, #444)', borderRadius: '10px' }}>
              <strong>Automatic Burmese Translation</strong>
              <p style={{ margin: '6px 0' }}>AI API ဖြင့် ဘာသာပြန်နေပါတယ်။ {translationProgress}%</p>
              <div style={{ height: '8px', borderRadius: '8px', background: 'var(--border-color, #444)', overflow: 'hidden' }}>
                <div style={{ width: `${translationProgress}%`, height: '100%', background: 'var(--accent-color, #7c6cff)', transition: 'width 180ms ease' }} />
              </div>
            </div>
          )}
          <p className="setting-note">
            Original Script ရရှိပြီးတာနဲ့ Render Backend ရှိ OPENAI_API_KEY ကို အသုံးပြုပြီး ChatGPT API ဖြင့် မူရင်း ID၊ Timestamp နှင့် Original Script ကို မပြောင်းလဲဘဲ မြန်မာဘာသာပြန်ပါမယ်။ OPENAI_API_KEY မထည့်ရသေးလျှင် Cloudflare AI fallback ကို သုံးပါမယ်။ မအောင်မြင်တဲ့အပိုင်းကို ပြန်စနိုင်ပါတယ်။
          </p>
          {originalItems.length > 0 && originalItems.some((item) => !importedTranslations[item.id]?.trim()) && (
            <button
              className="primary-button"
              onClick={() => void translateOriginalScriptAutomatically(originalItems)}
              disabled={translating || extracting}
              style={{ marginTop: '12px' }}
            >
              <RefreshCw size={17} />
              {' '}မြန်မာဘာသာပြန်မှု ပြန်စရန်
            </button>
          )}
          
        </div>

        <div className="panel" style={{ marginTop: '20px' }}>
          <h3><Sparkles size={17} /> ChatGPT မှ ဘာသာပြန်ပြီး ပြန်ထည့်ရန်</h3>
          <p className="setting-note">Original Script နဲ့ Timestamp တွေပါဝင်တဲ့ Prompt ကို Download လုပ်ပြီး ChatGPT မှာ ဘာသာပြန်ပါ။ ChatGPT ရဲ့ JSON အဖြေကို အောက်မှာ Paste လုပ်ပြီး Import နှိပ်ပါ။ Hook ကိုလည်း သီးခြားသိမ်းပေးပါမယ်။</p>
          <button className="primary-button" onClick={downloadChatGPTTranslationPack} disabled={!originalItems.length || translating || extracting} style={{ width: '100%' }}>
            <Download size={17} /> ChatGPT Translation + Hook Prompt Download
          </button>
          <textarea
            value={translationJson}
            onChange={(event) => setTranslationJson(event.target.value)}
            placeholder={'ChatGPT ကပေးတဲ့ JSON ကို ဒီမှာ Paste လုပ်ပါ...'}
            rows={8}
            style={{ width: '100%', boxSizing: 'border-box', marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color, #444)', background: 'var(--input-bg, transparent)', color: 'inherit', font: 'inherit' }}
          />
          <button className="primary-button" onClick={importChatGPTTranslations} disabled={!translationJson.trim() || !originalItems.length || translating || extracting} style={{ width: '100%', marginTop: '8px' }}>
            <FileText size={17} /> Import ChatGPT Burmese JSON + Hook
          </button>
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
              Original Script ထုတ်ယူတဲ့အခါ Scene များကို အလိုအလျောက်
              ခွဲခြားပြီး Timestamp အလိုက် Burmese Script ထည့်သိမ်းပေးပါမယ်။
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
                    placeholder={`Scene ${index + 1} အတွက် အလိုအလျောက် ဘာသာပြန်ထားသော မြန်မာ Script...`}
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
