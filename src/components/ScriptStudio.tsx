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
} from 'lucide-react';

import type { RecapProject } from '../types/project';
import type { ImportedVideo } from '../services/videoService';

interface ScriptStudioProps {
  project: RecapProject | null;
  video: ImportedVideo | null;
  scriptStyle: string;
  voiceTone: string;
}

interface SceneItem {
  id: string;
  start: number;
  end: number;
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

interface AIFrame {
  mimeType: 'image/jpeg';
  data: string;
}

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const BATCH_SIZE = 1;
const MAX_ATTEMPTS = 3;
const RETRY_DELAYS = [2000, 5000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remaining = Math.floor(safe % 60);
  const milliseconds = Math.floor((safe % 1) * 1000);

  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

function waitForMetadata(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (video.readyState >= 1 && video.duration > 0) {
      resolve();
      return;
    }

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Video metadata ဖတ်မရပါ။'));
    }, 20000);

    function cleanup() {
      window.clearTimeout(timeout);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    }

    function onLoaded() {
      cleanup();
      resolve();
    }

    function onError() {
      cleanup();
      reject(new Error('Video ဖွင့်မရပါ။'));
    }

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
  });
}

function seekVideo(
  video: HTMLVideoElement,
  time: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(
      0,
      Math.min(time, Math.max(0, video.duration - 0.05))
    );

    if (Math.abs(video.currentTime - target) < 0.01) {
      resolve();
      return;
    }

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Video Frame ဖတ်ချိန် ကျော်လွန်သွားပါတယ်။'));
    }, 12000);

    function cleanup() {
      window.clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    }

    function onSeeked() {
      cleanup();
      resolve();
    }

    function onError() {
      cleanup();
      reject(new Error('Video Frame ဖတ်မရပါ။'));
    }

    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = target;
  });
}

async function captureSceneFrame(
  video: HTMLVideoElement,
  scene: SceneItem
): Promise<AIFrame> {
  const middleTime = scene.start + (scene.end - scene.start) / 2;

  await seekVideo(video, middleTime);

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('Video Frame အရွယ်အစား မရရှိပါ။');
  }

  const scale = Math.min(
    1,
    480 / Math.max(sourceWidth, sourceHeight)
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));

  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('Canvas အသုံးပြုမရပါ။');
  }

  context.drawImage(video, 0, 0, canvas.width, canvas.height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.55);
  const base64 = dataUrl.split(',')[1];

  if (!base64 || base64.length > 1500000) {
    throw new Error('Scene ပုံ Data မမှန်ကန်ပါ။');
  }

  return {
    mimeType: 'image/jpeg',
    data: base64,
  };
}

async function requestWithRetry(
  url: string,
  options: RequestInit
): Promise<Response> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(90000),
      });

      if (
        ![429, 500, 502, 503, 504].includes(response.status) ||
        attempt === MAX_ATTEMPTS
      ) {
        return response;
      }
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) {
        throw error;
      }
    }

    await sleep(RETRY_DELAYS[attempt - 1] || 5000);
  }

  throw new Error('Gemini API တုံ့ပြန်မှု မရရှိပါ။');
}

function readSavedScripts(key: string): Record<string, string> {
  const saved = sessionStorage.getItem(key);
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

export default function ScriptStudio({
  project,
  video,
  scriptStyle,
  voiceTone,
}: ScriptStudioProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [videoName, setVideoName] = useState('');
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);

  const sceneStorageKey = project
    ? `recapforge-scenes-${project.id}`
    : '';

  const scriptStorageKey = project
    ? `recapforge-scripts-${project.id}`
    : '';

  const validScenes = useMemo(
    () => [...scenes].sort((a, b) => a.start - b.start),
    [scenes]
  );

  useEffect(() => {
    if (!project) {
      setScenes([]);
      setScripts({});
      setVideoName('');
      setMessage('');
      return;
    }

    setLoading(true);

    try {
      const savedScenes = sessionStorage.getItem(
        `recapforge-scenes-${project.id}`
      );

      const restoredScripts = readSavedScripts(
        `recapforge-scripts-${project.id}`
      );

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
        setMessage('Scene Detector မှာ Scene တွေကို အရင် Save လုပ်ပါ။');
      }

      setScripts(restoredScripts);
    } catch (error) {
      console.error('Script Studio loading failed:', error);
      setScenes([]);
      setScripts({});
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

    sessionStorage.setItem(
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
      setMessage('ဇာတ်ညွှန်းများကို Browser Session မှာ သိမ်းပြီးပါပြီ။');
    } catch (error) {
      console.error('Script save failed:', error);
      setMessage('ဇာတ်ညွှန်း သိမ်းဆည်းရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  function reloadScenes() {
    if (!project || !sceneStorageKey) return;

    try {
      const saved = sessionStorage.getItem(sceneStorageKey);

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
      setMessage(`${restored.length} Scenes ကို ပြန်ဖတ်ပြီးပါပြီ။`);
    } catch (error) {
      console.error('Scene reload failed:', error);
      setMessage('Scene ပြန်ဖတ်ရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  async function generateScripts() {
    if (!project || !video || generating) {
      setMessage('Project နဲ့ Video ကို အရင်ရွေးချယ်ပါ။');
      return;
    }

    if (!validScenes.length) {
      setMessage('AI ရေးသားရန် Scene မရှိသေးပါ။');
      return;
    }

    const latestScripts = readSavedScripts(scriptStorageKey);

    const combinedScripts = {
      ...scripts,
      ...latestScripts,
    };

    const missingScenes = validScenes.filter(
      (scene) => !(combinedScripts[scene.id] || '').trim()
    );

    if (!missingScenes.length) {
      setMessage('Scene အားလုံးမှာ ဇာတ်ညွှန်း ရှိပြီးသားပါ။');
      return;
    }

    if (!API_URL) {
      setMessage('Vercel မှာ VITE_API_URL မရှိပါ။');
      return;
    }

    setGenerating(true);
    setGenerationProgress(0);

    const objectUrl = URL.createObjectURL(video.file);
    const frameVideo = document.createElement('video');

    frameVideo.muted = true;
    frameVideo.playsInline = true;
    frameVideo.preload = 'auto';
    frameVideo.src = objectUrl;

    let completed = 0;
    let failed = 0;
    let lastError = '';

    try {
      await waitForMetadata(frameVideo);

      for (let offset = 0; offset < missingScenes.length; offset += BATCH_SIZE) {
        const batch = missingScenes.slice(offset, offset + BATCH_SIZE);
        const scene = batch[0];
        const sceneNumber = validScenes.findIndex(
          (item) => item.id === scene.id
        ) + 1;

        setMessage(
          `Scene ${sceneNumber}/${validScenes.length} ကို Gemini AI ရေးသားနေပါတယ်။`
        );

        try {
          const frame = await captureSceneFrame(frameVideo, scene);

          const response = await requestWithRetry(
            `${API_URL}/api/ai/generate-script`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                scenes: [{
                  id: scene.id,
                  start: scene.start,
                  end: scene.end,
                  frames: [frame],
                }],
                scriptStyle,
                voiceTone,
              }),
            }
          );

          let result: any;

          try {
            result = await response.json();
          } catch {
            throw new Error(`HTTP ${response.status}: Response ဖတ်မရပါ။`);
          }

          if (!response.ok || !result.success) {
            throw new Error(
              result.error || `Gemini API Error: HTTP ${response.status}`
            );
          }

          if (!Array.isArray(result.scripts)) {
            throw new Error('Gemini မှ Script Data မမှန်ကန်ပါ။');
          }

          const received = result.scripts.find(
            (item: SceneScript) =>
              item &&
              item.sceneId === scene.id &&
              typeof item.text === 'string' &&
              item.text.trim()
          );

          if (!received) {
            throw new Error('ဒီ Scene အတွက် Script မရရှိပါ။');
          }

          const current = readSavedScripts(scriptStorageKey);
          const next = {
            ...current,
            ...scripts,
          };

          if (!(next[scene.id] || '').trim()) {
            next[scene.id] = received.text.trim();
          }

          persistScripts(next);
          completed++;
        } catch (error) {
          failed++;
          lastError = error instanceof Error
            ? error.message
            : 'Unknown Error';

          console.error(`Scene ${sceneNumber} generation failed:`, error);
        }

        setGenerationProgress(
          Math.round(((offset + 1) / missingScenes.length) * 100)
        );
      }

      const remaining = validScenes.filter(
        (scene) => !(
          readSavedScripts(scriptStorageKey)[scene.id] ||
          scripts[scene.id] ||
          ''
        ).trim()
      ).length;

      if (remaining === 0) {
        setMessage(`အောင်မြင်ပါပြီ။ Scene ${completed} ခုအတွက် Script ရရှိပါပြီ။`);
      } else {
        setMessage(
          `ပြီးဆုံးပါပြီ။ အောင်မြင် ${completed} ခု၊ မအောင်မြင် ${failed} ခု၊ ကျန်ရှိ ${remaining} ခု။ ${lastError}`
        );
      }
    } catch (error) {
      console.error('Gemini generation failed:', error);
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gemini AI ဇာတ်ညွှန်းရေးသားမှု မအောင်မြင်ပါ။'
      );
    } finally {
      frameVideo.pause();
      frameVideo.removeAttribute('src');
      frameVideo.load();
      URL.revokeObjectURL(objectUrl);
      setGenerating(false);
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
              Gemini AI ဖြင့် Scene များအလိုက် Movie Recap ဇာတ်ညွှန်းရေးပါ။
            </p>
          </div>
          <BookOpen size={26} />
        </div>

        <div className="scene-video-info">
          <Film size={18} />
          <div>
            <strong>{project.name}</strong>
            <span>{videoName || video?.name || 'Video မသတ်မှတ်ရသေးပါ။'}</span>
          </div>
        </div>

        <div className="panel" style={{ marginTop: '16px' }}>
          <h3>
            <Sparkles size={17} />
            {' '}Gemini AI Settings
          </h3>

          <p>Script Style: <strong>{scriptStyle}</strong></p>
          <p>Voice Tone: <strong>{voiceTone}</strong></p>

          <p className="setting-note">
            ရှိပြီးသား Scene Script များကို မပြောင်းဘဲ
            စာမရှိသေးသော Scene များကိုသာ AI ရေးပေးပါမယ်။
          </p>

          <button
            className="primary-button"
            onClick={generateScripts}
            disabled={generating || loading || !video}
            style={{ width: '100%' }}
          >
            <Sparkles size={17} />
            {generating
              ? `Gemini ရေးသားနေပါတယ်... ${generationProgress}%`
              : 'Generate Missing Scripts with Gemini AI'}
          </button>

          {generating && (
            <progress
              value={generationProgress}
              max="100"
              style={{ width: '100%', marginTop: '12px' }}
            />
          )}
        </div>

        <div className="section-heading" style={{ marginTop: '20px' }}>
          <div>
            <h2>Scene Scripts</h2>
            <p>{validScenes.length} Scenes</p>
          </div>

          <button
            className="primary-button"
            onClick={reloadScenes}
            disabled={loading || generating}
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
                    placeholder={`Scene ${index + 1} အတွက် မြန်မာ Movie Recap ဇာတ်ညွှန်း ရေးပါ...`}
                    rows={5}
                    disabled={generating}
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
              disabled={generating}
              style={{ width: '100%' }}
            >
              <Save size={17} />
              Save All Scripts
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
          {' '}Scene နဲ့ Script များကို Browser Session ထဲမှာ သိမ်းထားပါတယ်။
        </p>
      </div>
    </section>
  );
    }
