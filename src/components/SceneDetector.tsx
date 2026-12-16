
import { useEffect, useMemo, useState } from 'react';
import {
  Clapperboard,
  Film,
  Play,
  Plus,
  Trash2,
  Save,
  Clock,
  Video,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

import type { ImportedVideo } from '../services/videoService';
import type { RecapProject } from '../types/project';
import { getProjectStorageItem, setProjectStorageItem } from '../utils/projectStorage';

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

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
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

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };

    const onLoaded = () => {
      cleanup();
      resolve();
    };

    const onError = () => {
      cleanup();
      reject(new Error('Video ကို ဖွင့်မရပါ။'));
    };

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
      Math.min(time, Math.max(0, video.duration - 0.02))
    );

    if (Math.abs(video.currentTime - target) < 0.01) {
      resolve();
      return;
    }

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Video Frame ဖတ်ချိန် ကျော်လွန်သွားပါတယ်။'));
    }, 10000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    const onSeeked = () => {
      cleanup();
      resolve();
    };

    const onError = () => {
      cleanup();
      reject(new Error('Video Frame ဖတ်မရပါ။'));
    };

    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);

    video.currentTime = target;
  });
}

/**
 * Compare frames using both spatial differences
 * and RGB histogram differences.
 */
function compareFrames(
  previous: Uint8ClampedArray,
  current: Uint8ClampedArray
): number {
  if (
    previous.length === 0 ||
    previous.length !== current.length
  ) {
    return 0;
  }

  const bins = 16;
  const previousHist = new Float64Array(bins * 3);
  const currentHist = new Float64Array(bins * 3);

  const pixelCount = previous.length / 4;

  let spatialDifference = 0;

  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4;

    let pixelDifference = 0;

    for (let channel = 0; channel < 3; channel++) {
      const oldValue = previous[offset + channel];
      const newValue = current[offset + channel];

      pixelDifference += Math.abs(oldValue - newValue) / 255;

      const oldBin = Math.min(
        bins - 1,
        Math.floor(oldValue / 16)
      );

      const newBin = Math.min(
        bins - 1,
        Math.floor(newValue / 16)
      );

      previousHist[channel * bins + oldBin]++;
      currentHist[channel * bins + newBin]++;
    }

    spatialDifference += pixelDifference / 3;
  }

  spatialDifference /= pixelCount;

  let histogramDifference = 0;

  for (let i = 0; i < previousHist.length; i++) {
    histogramDifference += Math.abs(
      previousHist[i] / pixelCount -
      currentHist[i] / pixelCount
    );
  }

  histogramDifference /= 6;

  // Spatial comparison is weighted more heavily.
  return (
    spatialDifference * 0.65 +
    histogramDifference * 0.35
  );
}

async function detectScenesAutomatically(
  file: File,
  duration: number,
  threshold: number,
  onProgress: (value: number) => void
): Promise<SceneItem[]> {
  const detectorVideo = document.createElement('video');

  detectorVideo.muted = true;
  detectorVideo.playsInline = true;
  detectorVideo.preload = 'auto';

  const objectUrl = URL.createObjectURL(file);
  detectorVideo.src = objectUrl;

  try {
    await waitForMetadata(detectorVideo);

    if (
      !Number.isFinite(detectorVideo.duration) ||
      detectorVideo.duration <= 0
    ) {
      throw new Error('Video Duration မမှန်ကန်ပါ။');
    }

    const actualDuration = Math.min(
      duration > 0 ? duration : detectorVideo.duration,
      detectorVideo.duration
    );

    if (actualDuration <= 0) {
      throw new Error('Video Duration မမှန်ကန်ပါ။');
    }

    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 54;

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    });

    if (!context) {
      throw new Error('Canvas အသုံးပြုမရပါ။');
    }

    // Sample more frequently so short transitions are less likely to be missed.
    const interval = 0.25;
    const minimumSceneDuration = 1.0;
    // Guardrail: avoid leaving a very long scene when visual changes are subtle.
    // This is a fallback split, not a claim that a true cut occurred.
    const maximumSceneDuration = 10.0;

    const boundaries: number[] = [0];

    let previousFrame: Uint8ClampedArray | null = null;
    let lastBoundary = 0;

    const totalSamples = Math.max(
      1,
      Math.ceil(actualDuration / interval)
    );

    for (let index = 0; index <= totalSamples; index++) {
      const time = Math.min(
        index * interval,
        Math.max(0, actualDuration - 0.05)
      );

      await seekVideo(detectorVideo, time);

      context.drawImage(
        detectorVideo,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const currentFrame = new Uint8ClampedArray(
        context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        ).data
      );

      if (previousFrame) {
        const difference = compareFrames(
          previousFrame,
          currentFrame
        );

        const enoughTimePassed =
          time - lastBoundary >= minimumSceneDuration;

        const notNearVideoEnd =
          time < actualDuration - minimumSceneDuration;
        const maximumDurationReached =
          time - lastBoundary >= maximumSceneDuration;

        if (notNearVideoEnd && enoughTimePassed && difference >= threshold) {
          boundaries.push(time);
          lastBoundary = time;
        } else if (maximumDurationReached && notNearVideoEnd) {
          // Prevent long unbroken segments when the visual-difference score
          // stays below the selected threshold for an extended period.
          boundaries.push(time);
          lastBoundary = time;
        }
      }

      previousFrame = currentFrame;

      if (index % 5 === 0 || index === totalSamples) {
        onProgress(
          Math.min(
            100,
            Math.round(
              ((index + 1) / (totalSamples + 1)) * 100
            )
          )
        );
      }

      if (time >= actualDuration - 0.05) {
        break;
      }
    }

    boundaries.push(actualDuration);

    const scenes: SceneItem[] = [];

    for (
      let index = 0;
      index < boundaries.length - 1;
      index++
    ) {
      const start = boundaries[index];
      const end = boundaries[index + 1];

      if (end <= start) continue;

      if (
        end - start < minimumSceneDuration &&
        scenes.length > 0
      ) {
        scenes[scenes.length - 1].end = end;
        continue;
      }

      scenes.push({
        id: createId(),
        start,
        end,
      });
    }

    if (scenes.length > 0) {
      scenes[scenes.length - 1].end = actualDuration;
    } else {
      scenes.push({
        id: createId(),
        start: 0,
        end: actualDuration,
      });
    }

    onProgress(100);

    return scenes;
  } finally {
    detectorVideo.pause();
    detectorVideo.removeAttribute('src');
    detectorVideo.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export default function SceneDetector({
  video,
  project,
}: SceneDetectorProps) {
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [message, setMessage] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [threshold, setThreshold] = useState(0.22);

  const totalDuration = video?.duration || 0;

  const validScenes = useMemo(
    () =>
      [...scenes].sort((a, b) => a.start - b.start),
    [scenes]
  );

  useEffect(() => {
    if (!project) {
      setScenes([]);
      return;
    }

    try {
      const saved = getProjectStorageItem(
        `recapforge-scenes-${project.id}`
      );

      if (saved) {
        const payload = JSON.parse(saved);

        if (Array.isArray(payload.scenes)) {
          const restored = payload.scenes.filter(
            (scene: SceneItem) =>
              scene &&
              typeof scene.id === 'string' &&
              Number.isFinite(scene.start) &&
              Number.isFinite(scene.end) &&
              scene.end > scene.start
          );

          setScenes(restored);
          setMessage(
            'သိမ်းထားတဲ့ Scene များကို ပြန်ဖွင့်ပြီးပါပြီ။'
          );
          return;
        }
      }
    } catch (error) {
      console.error('Scene loading failed:', error);
    }

    setScenes([]);
    setMessage('');
  }, [project?.id]);

  function addScene() {
    if (!video) return;

    const start = Math.min(
      Math.max(0, currentTime),
      totalDuration
    );

    const existing = validScenes.some(
      (scene) => Math.abs(scene.start - start) < 0.5
    );

    if (existing) {
      setMessage('ဒီအချိန်မှာ Scene ရှိပြီးသားပါ။');
      return;
    }

    const nextScene: SceneItem = {
      id: createId(),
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
    if (!Number.isFinite(value)) return;

    setScenes((previous) =>
      previous.map((scene) => {
        if (scene.id !== id) return scene;

        const safeValue = Math.max(
          0,
          Math.min(value, totalDuration)
        );

        const updated = {
          ...scene,
          [field]: safeValue,
        };

        if (updated.end < updated.start) {
          if (field === 'start') {
            updated.end = updated.start;
          } else {
            updated.start = updated.end;
          }
        }

        return updated;
      })
    );
  }

  function removeScene(id: string) {
    setScenes((previous) =>
      previous.filter((scene) => scene.id !== id)
    );

    setMessage('Scene ကို ဖယ်ရှားပြီးပါပြီ။');
  }

  async function runAutomaticDetection() {
    if (!video || detecting) return;

    setDetecting(true);
    setProgress(0);
    setMessage('Video Frame များကို စစ်ဆေးနေပါတယ်။');

    try {
      const detected = await detectScenesAutomatically(
        video.file,
        totalDuration,
        threshold,
        setProgress
      );

      setScenes(detected);

      setMessage(
        `အလိုအလျောက် Scene ${detected.length} ခု ရှာတွေ့ပါတယ်။ ပြန်စစ်ပြီး Save လုပ်ပါ။`
      );
    } catch (error) {
      console.error(
        'Automatic scene detection failed:',
        error
      );

      setMessage(
        error instanceof Error
          ? error.message
          : 'Automatic Scene Detection မအောင်မြင်ပါ။'
      );
    } finally {
      setDetecting(false);
    }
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
      setProjectStorageItem(
        `recapforge-scenes-${project.id}`,
        JSON.stringify(payload)
      );

      setMessage(
        `${validScenes.length} Scenes ကို Browser Session မှာ သိမ်းပြီးပါပြီ။`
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
            <p>
              Video ကို အလိုအလျောက် Scene ခွဲခြားနိုင်ပါတယ်။
            </p>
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
            disabled={detecting}
          >
            <Plus size={17} />
            Add Scene Here
          </button>
        </div>

        <div
          style={{
            marginTop: '20px',
            padding: '16px',
            border: '1px solid var(--border-color, #333)',
            borderRadius: '12px',
          }}
        >
          <h3 style={{ marginTop: 0 }}>
            <RefreshCw size={17} />
            {' '}Automatic Scene Detection
          </h3>

          <p>
            Video Frame များကို စစ်ဆေးပြီး Scene ပြောင်းလဲနိုင်တဲ့
            နေရာများကို အလိုအလျောက် ရှာပေးပါမယ်။
          </p>

          <label
            style={{
              display: 'block',
              marginBottom: '12px',
            }}
          >
            Detection Sensitivity: {threshold.toFixed(2)}

            <input
              type="range"
              min="0.10"
              max="0.45"
              step="0.01"
              value={threshold}
              disabled={detecting}
              onChange={(event) =>
                setThreshold(Number(event.target.value))
              }
              style={{
                display: 'block',
                width: '100%',
                marginTop: '8px',
              }}
            />

            <span className="setting-note">
              Sensitivity နိမ့်လေ အသေးစားပြောင်းလဲမှုတွေကို ပိုမိုဖမ်းယူနိုင်ပါတယ်။
              မျက်နှာပြင်ပြောင်းလဲမှု မတွေ့ရင်လည်း Scene တစ်ခုကို ၁၀ စက္ကန့်ထက်
              မရှည်စေဖို့ အပိုင်းခွဲပေးပါမယ်။
            </span>
          </label>

          <button
            className="primary-button"
            onClick={runAutomaticDetection}
            disabled={detecting}
            style={{ width: '100%' }}
          >
            <RefreshCw size={17} />

            {detecting
              ? `Detecting... ${progress}%`
              : 'Auto Detect Scenes'}
          </button>

          {detecting && (
            <div style={{ marginTop: '12px' }}>
              <progress
                value={progress}
                max="100"
                style={{ width: '100%' }}
              />

              <p className="setting-note">
                Video Frame များကို စစ်ဆေးနေပါတယ်။
                ဒီအချိန်မှာ Browser ကို မပိတ်ပါနဲ့။
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="panel scene-list-panel">
        <div className="section-heading">
          <div>
            <h2>Scene List</h2>
            <p>{validScenes.length} scenes found</p>
          </div>

          <button
            className="primary-button"
            onClick={saveScenes}
            disabled={detecting}
          >
            <Save size={17} />
            Save Scenes
          </button>
        </div>

        {validScenes.length === 0 ? (
          <div className="empty-message">
            <Video size={28} />
            <p>Scene များ မထည့်ရသေးပါ။</p>
            <p>Auto Detect Scenes ကို စမ်းသုံးနိုင်ပါတယ်။</p>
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

                    <strong
                      style={{
                        display: 'block',
                        fontSize: '12px',
                        marginBottom: '4px',
                      }}
                    >
                      {formatTime(scene.start)}
                    </strong>

                    <input
                      type="number"
                      min="0"
                      max={totalDuration}
                      step="0.1"
                      value={scene.start.toFixed(1)}
                      disabled={detecting}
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

                    <strong
                      style={{
                        display: 'block',
                        fontSize: '12px',
                        marginBottom: '4px',
                      }}
                    >
                      {formatTime(scene.end)}
                    </strong>

                    <input
                      type="number"
                      min="0"
                      max={totalDuration}
                      step="0.1"
                      value={scene.end.toFixed(1)}
                      disabled={detecting}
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
                  {formatTime(
                    Math.max(0, scene.end - scene.start)
                  )}
                </div>

                <button
                  className="icon-button"
                  onClick={() => removeScene(scene.id)}
                  disabled={detecting}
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
          {' '}Scene များကို Browser Session ထဲမှာသာ သိမ်းထားပါတယ်။
          Auto Detection ရလဒ်ကို ပြန်စစ်ပြီးမှ Save လုပ်ပါ။
        </p>
      </div>
    </section>
  );
}
