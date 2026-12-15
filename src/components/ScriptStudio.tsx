
import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Save,
  RefreshCw,
  Film,
  Clock,
  AlertCircle,
  FileText,
} from 'lucide-react';

import type { RecapProject } from '../types/project';

interface ScriptStudioProps {
  project: RecapProject | null;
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

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const remaining = Math.floor(safe % 60);
  const milliseconds = Math.floor((safe % 1) * 1000);

  return `${String(minutes).padStart(2, '0')}:${String(
    remaining
  ).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

export default function ScriptStudio({
  project,
}: ScriptStudioProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [videoName, setVideoName] = useState('');
  const [scripts, setScripts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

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

      const savedScripts = sessionStorage.getItem(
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

        setMessage(
          restoredScenes.length > 0
            ? `${restoredScenes.length} Scenes ကို Scene Detector မှ ရယူပြီးပါပြီ။`
            : 'ဒီ Project မှာ Scene မတွေ့သေးပါ။'
        );
      } else {
        setScenes([]);
        setVideoName('');
        setMessage(
          'Scene Detector မှာ Scene တွေကို အရင် Save လုပ်ပေးပါ။'
        );
      }

      if (savedScripts) {
        const parsed = JSON.parse(savedScripts);

        const restoredScripts: Record<string, string> = {};

        if (Array.isArray(parsed)) {
          parsed.forEach((item: SceneScript) => {
            if (
              item &&
              typeof item.sceneId === 'string' &&
              typeof item.text === 'string'
            ) {
              restoredScripts[item.sceneId] = item.text;
            }
          });
        }

        setScripts(restoredScripts);
      } else {
        setScripts({});
      }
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

  function saveScripts() {
    if (!project || !scriptStorageKey) {
      setMessage('Project မရှိသေးပါ။');
      return;
    }

    try {
      const payload: SceneScript[] = validScenes.map((scene) => ({
        sceneId: scene.id,
        text: scripts[scene.id] || '',
      }));

      sessionStorage.setItem(
        scriptStorageKey,
        JSON.stringify(payload)
      );

      setMessage(
        `${payload.length} Scenes ရဲ့ ဇာတ်ညွှန်းများကို Browser Session မှာ သိမ်းပြီးပါပြီ။`
      );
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
      setVideoName(
        typeof payload.videoName === 'string'
          ? payload.videoName
          : ''
      );

      setMessage(`${restored.length} Scenes ကို ပြန်ဖတ်ပြီးပါပြီ။`);
    } catch (error) {
      console.error('Scene reload failed:', error);
      setMessage('Scene ပြန်ဖတ်ရာမှာ အမှားဖြစ်နေပါတယ်။');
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
              Scene များအလိုက် Movie Recap ဇာတ်ညွှန်း ရေးသားနိုင်ပါတယ်။
            </p>
          </div>

          <BookOpen size={26} />
        </div>

        <div className="scene-video-info">
          <Film size={18} />

          <div>
            <strong>{project.name}</strong>
            <span>{videoName || 'Video မသတ်မှတ်ရသေးပါ။'}</span>
          </div>
        </div>

        <div className="section-heading" style={{ marginTop: '20px' }}>
          <div>
            <h2>Scene Scripts</h2>
            <p>{validScenes.length} Scenes</p>
          </div>

          <button
            className="primary-button"
            onClick={reloadScenes}
            disabled={loading}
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
          {' '}လက်ရှိမှာ ဇာတ်ညွှန်းနဲ့ Scene များကို Browser Session
          ထဲမှာသာ သိမ်းထားပါတယ်။ AI အလိုအလျောက်ရေးသားစနစ်
          မချိတ်ဆက်ရသေးပါ။
        </p>
      </div>
    </section>
  );
}

