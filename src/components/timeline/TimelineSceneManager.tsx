
import { useMemo, useState } from 'react';

export interface TimelineScene {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  narration: string;
  enabled: boolean;
}

interface TimelineSceneManagerProps {
  initialScenes?: TimelineScene[];
  onScenesChange?: (scenes: TimelineScene[]) => void;
}

const createScene = (number: number): TimelineScene => ({
  id: crypto.randomUUID(),
  title: `Scene ${number}`,
  startTime: 0,
  endTime: 10,
  narration: '',
  enabled: true,
});

const formatTime = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;

  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
};

export default function TimelineSceneManager({
  initialScenes,
  onScenesChange,
}: TimelineSceneManagerProps) {
  const [scenes, setScenes] = useState<TimelineScene[]>(
    initialScenes ?? [createScene(1)]
  );

  const [selectedId, setSelectedId] = useState<string>(
    scenes[0]?.id ?? ''
  );

  const selectedScene = scenes.find(
    (scene) => scene.id === selectedId
  );

  const totalDuration = useMemo(
    () =>
      scenes
        .filter((scene) => scene.enabled)
        .reduce(
          (total, scene) =>
            total + Math.max(0, scene.endTime - scene.startTime),
          0
        ),
    [scenes]
  );

  const updateScenes = (updated: TimelineScene[]) => {
    setScenes(updated);
    onScenesChange?.(updated);

    if (!updated.some((scene) => scene.id === selectedId)) {
      setSelectedId(updated[0]?.id ?? '');
    }
  };

  const updateScene = (
    id: string,
    field: keyof TimelineScene,
    value: string | number | boolean
  ) => {
    updateScenes(
      scenes.map((scene) =>
        scene.id === id
          ? { ...scene, [field]: value }
          : scene
      )
    );
  };

  const addScene = () => {
    const next = createScene(scenes.length + 1);
    const lastScene = scenes[scenes.length - 1];

    if (lastScene) {
      next.startTime = lastScene.endTime;
      next.endTime = lastScene.endTime + 10;
    }

    updateScenes([...scenes, next]);
    setSelectedId(next.id);
  };

  const duplicateScene = (scene: TimelineScene) => {
    const copy: TimelineScene = {
      ...scene,
      id: crypto.randomUUID(),
      title: `${scene.title} Copy`,
      startTime: scene.endTime,
      endTime: scene.endTime + Math.max(
        1,
        scene.endTime - scene.startTime
      ),
    };

    updateScenes([...scenes, copy]);
    setSelectedId(copy.id);
  };

  const deleteScene = (id: string) => {
    updateScenes(scenes.filter((scene) => scene.id !== id));
  };

  const moveScene = (index: number, direction: -1 | 1) => {
    const target = index + direction;

    if (target < 0 || target >= scenes.length) return;

    const updated = [...scenes];
    [updated[index], updated[target]] = [
      updated[target],
      updated[index],
    ];

    updateScenes(updated);
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Timeline & Scene Manager</h2>
          <p className="mt-1 text-sm text-gray-400">
            Video Scene များကို အစဉ်လိုက် စီမံပါ။
          </p>
        </div>

        <button
          type="button"
          onClick={addScene}
          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold"
        >
          + Add Scene
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-white/5 p-3">
          <p className="text-xs text-gray-400">Total Scenes</p>
          <p className="mt-1 text-xl font-bold">{scenes.length}</p>
        </div>

        <div className="rounded-xl bg-white/5 p-3">
          <p className="text-xs text-gray-400">Active Scenes</p>
          <p className="mt-1 text-xl font-bold">
            {scenes.filter((scene) => scene.enabled).length}
          </p>
        </div>

        <div className="col-span-2 rounded-xl bg-white/5 p-3 sm:col-span-1">
          <p className="text-xs text-gray-400">Total Duration</p>
          <p className="mt-1 text-xl font-bold text-purple-300">
            {formatTime(totalDuration)}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {scenes.map((scene, index) => {
          const duration = Math.max(
            0,
            scene.endTime - scene.startTime
          );

          return (
            <div
              key={scene.id}
              className={`rounded-xl border p-3 ${
                selectedId === scene.id
                  ? 'border-purple-500 bg-purple-500/10'
                  : 'border-white/10 bg-white/5'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedId(scene.id)}
                  className="text-left font-semibold"
                >
                  {scene.title}
                  <span className="ml-2 text-xs text-gray-400">
                    {formatTime(scene.startTime)} - {formatTime(scene.endTime)}
                  </span>
                </button>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => moveScene(index, -1)}
                    disabled={index === 0}
                    className="rounded-lg bg-white/10 px-2 py-1 text-xs disabled:opacity-30"
                  >
                    ↑
                  </button>

                  <button
                    type="button"
                    onClick={() => moveScene(index, 1)}
                    disabled={index === scenes.length - 1}
                    className="rounded-lg bg-white/10 px-2 py-1 text-xs disabled:opacity-30"
                  >
                    ↓
                  </button>

                  <button
                    type="button"
                    onClick={() => duplicateScene(scene)}
                    className="rounded-lg bg-white/10 px-2 py-1 text-xs"
                  >
                    Copy
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteScene(scene.id)}
                    className="rounded-lg bg-red-500/15 px-2 py-1 text-xs text-red-300"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/40">
                <div
                  className="h-full rounded-full bg-purple-500"
                  style={{
                    width: `${Math.min(100, duration * 2)}%`,
                    opacity: scene.enabled ? 1 : 0.25,
                  }}
                />
              </div>

              <label className="mt-3 flex items-center gap-2 text-xs text-gray-400">
                <input
                  type="checkbox"
                  checked={scene.enabled}
                  onChange={(event) =>
                    updateScene(
                      scene.id,
                      'enabled',
                      event.target.checked
                    )
                  }
                  className="accent-purple-500"
                />
                Export တွင် ပါဝင်စေမည်
              </label>
            </div>
          );
        })}
      </div>

      {selectedScene && (
        <div className="space-y-4 rounded-xl border border-purple-500/30 bg-purple-500/5 p-4">
          <h3 className="font-semibold">Selected Scene Settings</h3>

          <div>
            <label className="mb-2 block text-xs text-gray-400">
              Scene Title
            </label>
            <input
              value={selectedScene.title}
              onChange={(event) =>
                updateScene(
                  selectedScene.id,
                  'title',
                  event.target.value
                )
              }
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-2 block text-xs text-gray-400">
                Start Time (seconds)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={selectedScene.startTime}
                onChange={(event) =>
                  updateScene(
                    selectedScene.id,
                    'startTime',
                    Math.max(0, Number(event.target.value))
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs text-gray-400">
                End Time (seconds)
              </label>
              <input
                type="number"
                min={selectedScene.startTime}
                step="0.1"
                value={selectedScene.endTime}
                onChange={(event) =>
                  updateScene(
                    selectedScene.id,
                    'endTime',
                    Math.max(
                      selectedScene.startTime,
                      Number(event.target.value)
                    )
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs text-gray-400">
              Narration Script
            </label>
            <textarea
              rows={4}
              value={selectedScene.narration}
              onChange={(event) =>
                updateScene(
                  selectedScene.id,
                  'narration',
                  event.target.value
                )
              }
              placeholder="ဒီ Scene အတွက် ဇာတ်ကြောင်းရေးပါ..."
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm leading-6 outline-none focus:border-purple-500"
            />
          </div>
        </div>
      )}

      <p className="text-xs leading-5 text-gray-500">
        မှတ်ချက်။ လက်ရှိ Timeline သည် Scene အချက်အလက်များကို
        စီမံပေးသော UI ဖြစ်ပါတယ်။ မူရင်းဗီဒီယိုနှင့် တကယ့် Timeline
        Preview၊ Scene ဖြတ်တောက်ခြင်းနှင့် Export ချိတ်ဆက်မှုအတွက်
        Video Processing Backend လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
