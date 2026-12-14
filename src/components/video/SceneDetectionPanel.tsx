
import { useState } from 'react';

export interface DetectedScene {
  id: number;
  startTime: number;
  endTime: number;
  description: string;
  originalText: string;
}

interface SceneDetectionPanelProps {
  scenes: DetectedScene[];
  onScenesChange: (scenes: DetectedScene[]) => void;
  onAnalyze: () => void;
  isAnalyzing?: boolean;
}

export default function SceneDetectionPanel({
  scenes,
  onScenesChange,
  onAnalyze,
  isAnalyzing = false,
}: SceneDetectionPanelProps) {
  const [showDetails, setShowDetails] = useState(true);

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
  };

  const updateScene = (
    id: number,
    field: 'description' | 'originalText',
    value: string
  ) => {
    onScenesChange(
      scenes.map((scene) =>
        scene.id === id ? { ...scene, [field]: value } : scene
      )
    );
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            AI Scene Detection
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Movie ကို Scene အလိုက် ခွဲခြားစီစဉ်ရန်
          </p>
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing}
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isAnalyzing ? 'Analyzing...' : 'Analyze Scenes'}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-xs text-gray-400">Total Scenes</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {scenes.length}
          </p>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-xs text-gray-400">Detection Status</p>
          <p className="mt-1 text-sm font-semibold text-violet-400">
            {isAnalyzing ? 'Processing' : scenes.length ? 'Ready' : 'Waiting'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowDetails(!showDetails)}
        className="mt-5 flex w-full items-center justify-between rounded-lg bg-white/5 p-3 text-sm text-white"
      >
        <span>Detected Scene List</span>
        <span>{showDetails ? '−' : '+'}</span>
      </button>

      {showDetails && (
        <div className="mt-3 space-y-3">
          {scenes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
              <p className="text-3xl">🎞️</p>
              <p className="mt-3 text-sm text-gray-400">
                Scene မတွေ့ရသေးပါ။
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Analyze Scenes ကိုနှိပ်ပြီး Detection စတင်ပါ။
              </p>
            </div>
          ) : (
            scenes.map((scene) => (
              <article
                key={scene.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-semibold text-white">
                    Scene {scene.id}
                  </span>
                  <span className="text-xs text-violet-400">
                    {formatTime(scene.startTime)} – {formatTime(scene.endTime)}
                  </span>
                </div>

                <label className="mb-2 block text-xs text-gray-400">
                  Visual Description
                </label>
                <textarea
                  value={scene.description}
                  onChange={(event) =>
                    updateScene(scene.id, 'description', event.target.value)
                  }
                  rows={2}
                  className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white outline-none focus:border-violet-500"
                  placeholder="Describe what happens in this scene..."
                />

                <label className="mb-2 mt-3 block text-xs text-gray-400">
                  Original Subtitle / Transcript
                </label>
                <textarea
                  value={scene.originalText}
                  onChange={(event) =>
                    updateScene(scene.id, 'originalText', event.target.value)
                  }
                  rows={2}
                  className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white outline-none focus:border-violet-500"
                  placeholder="Original subtitle or transcript..."
                />
              </article>
            ))
          )}
        </div>
      )}
    </section>
  );
}
