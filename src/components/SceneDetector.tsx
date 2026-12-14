
import { useMemo, useState } from 'react';
import {
  Clapperboard,
  Film,
  Play,
  Pause,
  Plus,
  Trash2,
  Save,
  Clock,
  Video,
  AlertCircle,
} from 'lucide-react';
import type { ImportedVideo } from '../services/videoService';
import type { RecapProject } from '../types/project';

interface SceneDetectorProps {
  video: ImportedVideo | null;
  project: RecapProject | null;
}

interface SceneItem {
  id: string;
  start: number;
  end: number;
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

export default function SceneDetector({
  video,
  project,
}: SceneDetectorProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');

  const totalDuration = video?.duration || 0;

  const validScenes = useMemo(
    () =>
      [...scenes].sort((a, b) => a.start - b.start),
    [scenes]
  );

  function addScene() {
    if (!video) return;

    const start = Math.min(currentTime, totalDuration);
    const existing = validScenes.some(
      (scene) => Math.abs(scene.start - start) < 0.5
    );

    if (existing) {
      setMessage('ဒီအချိန်မှာ Scene ရှိပြီးသားပါ။');
      return;
    }

    const nextScene: SceneItem = {
      id: `${Date.now()}-${Math.random()}`,
      start,
      end: Math.min(start + 5, totalDuration),
    };

    setScenes((previous) => [...previous, nextScene]);
    setMessage('Scene အသစ် ထည့်ပြီးပါပြီ။');
  }

  function updateScene(
    id: string,
    field: 'start' | 'end',
    value: number
  ) {
    setScenes((previous) =>
      previous.map((scene) => {
        if (scene.id !== id) return scene;

        const safeValue = Math.max(
          0,
          Math.min(value, totalDuration)
        );

        return {
          ...scene,
          [field]: safeValue,
        };
      })
    );
  }

  function removeScene(id: string) {
    setScenes((previous) =>
      previous.filter((scene) => scene.id !== id)
    );
    setMessage('Scene ကို ဖယ်ရှားပြီးပါပြီ။');
  }

  function saveScenes() {
    if (!video || !project) {
      setMessage('Project နဲ့ Video လိုအပ်ပါတယ်။');
      return;
    }

    const payload = {
      projectId: project.id,
      projectName: project.name,
      videoName: video.name,
      scenes: validScenes,
    };

    try {
      sessionStorage.setItem(
        `recapforge-scenes-${project.id}`,
        JSON.stringify(payload)
      );

      setMessage(
        `${validScenes.length} Scenes ကို ဒီ Browser Session မှာ သိမ်းပြီးပါပြီ။`
      );
    } catch (error) {
      console.error('Scene save failed:', error);
      setMessage('Scene သိမ်းရာမှာ အမှားဖြစ်နေပါတယ်။');
    }
  }

  function seekTo(time: number) {
    setCurrentTime(time);
    const player = document.getElementById(
      'scene-detector-video'
    ) as HTMLVideoElement | null;

    if (player) {
      player.currentTime = time;
    }
  }

  if (!video || !project) {
    return (
      <section className="page-placeholder panel">
        <div className="placeholder-icon">
          <Clapperboard size={30} />
        </div>

        <h1>Scene Detector</h1>

        <p>
          Scene Detector အသုံးပြုရန် My Projects ထဲမှာ
          Movie Video ကို အရင် Import လုပ်ပါ။
        </p>
      </section>
    );
  }

  return (
    <section className="scene-detector-workspace">
      <div className="panel">
        <div className="section-heading">
          <div>
            <h1>Scene Detector</h1>
            <p>Movie scenes ကို ကြည့်ရှုပြီး အချိန်သတ်မှတ်ပါ။</p>
          </div>
          <Clapperboard size={26} />
        </div>

        <div className="scene-video-info">
          <Film size={18} />
          <div>
            <strong>{project.name}</strong>
            <span>{video.name}</span>
          </div>
        </div>

        <video
          id="scene-detector-video"
          src={video.previewUrl}
          controls
          playsInline
          preload="metadata"
          onTimeUpdate={(event) => {
            setCurrentTime(event.currentTarget.currentTime);
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          style={{
            display: 'block',
            width: '100%',
            maxHeight: '460px',
            background: '#000',
            borderRadius: '12px',
            marginTop: '18px',
          }}
        />

        <div className="scene-player-controls">
          <div>
            <Clock size={17} />
            <strong>{formatTime(currentTime)}</strong>
            <span>/ {formatTime(totalDuration)}</span>
          </div>

          <button
            className="primary-button"
            onClick={addScene}
          >
            <Plus size={17} />
            Add Scene Here
          </button>
        </div>
      </div>

      <div className="panel scene-list-panel">
        <div className="section-heading">
          <div>
            <h2>Scene List</h2>
            <p>{validScenes.length} scenes added</p>
          </div>

          <button
            className="primary-button"
            onClick={saveScenes}
          >
            <Save size={17} />
            Save Scenes
          </button>
        </div>

        {validScenes.length === 0 ? (
          <div className="empty-message">
            <Video size={28} />
            <p>Scene များ မထည့်ရသေးပါ။</p>
            <p>Video ကိုဖွင့်ပြီး Add Scene Here ကိုနှိပ်ပါ။</p>
          </div>
        ) : (
          <div className="scene-list">
            {validScenes.map((scene, index) => (
              <div className="scene-row" key={scene.id}>
                <div className="scene-number">
                  {String(index + 1).padStart(2, '0')}
                </div>

                <button
                  className="icon-button"
                  onClick={() => seekTo(scene.start)}
                  aria-label="Preview scene"
                >
                  <Play size={17} />
                </button>

                <div className="scene-time-fields">
                  <label>
                    <span>Start</span>
                    <input
                      type="number"
                      min="0"
                      max={totalDuration}
                      step="0.1"
                      value={scene.start.toFixed(1)}
                      onChange={(event) =>
                        updateScene(
                          scene.id,
                          'start',
                          Number(event.target.value)
                        )
                      }
                    />
                  </label>

                  <label>
                    <span>End</span>
                    <input
                      type="number"
                      min="0"
                      max={totalDuration}
                      step="0.1"
                      value={scene.end.toFixed(1)}
                      onChange={(event) =>
                        updateScene(
                          scene.id,
                          'end',
                          Number(event.target.value)
                        )
                      }
                    />
                  </label>
                </div>

                <div className="scene-duration">
                  {formatTime(Math.max(0, scene.end - scene.start))}
                </div>

                <button
                  className="icon-button"
                  onClick={() => removeScene(scene.id)}
                  aria-label="Delete scene"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        )}

        {message && (
          <p className="setting-note" role="status">
            {message}
          </p>
        )}

        <p className="setting-note">
          <AlertCircle size={15} />
          လက်ရှိ Scene များကို Browser Session ထဲမှာသာ သိမ်းထားပါတယ်။
        </p>
      </div>
    </section>
  );
}
