
import { useState } from 'react';

export interface VideoEditSettings {
  zoom: number;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  cropRatio: string;
  blur: number;
  brightness: number;
  contrast: number;
  watermark: string;
  watermarkEnabled: boolean;
}

interface VideoEditorPanelProps {
  onSettingsChange: (settings: VideoEditSettings) => void;
}

const DEFAULT_SETTINGS: VideoEditSettings = {
  zoom: 1,
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
  cropRatio: '9:16',
  blur: 0,
  brightness: 100,
  contrast: 100,
  watermark: '',
  watermarkEnabled: false,
};

export default function VideoEditorPanel({
  onSettingsChange,
}: VideoEditorPanelProps) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const update = (changes: Partial<VideoEditSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    onSettingsChange(next);
  };

  const reset = () => {
    setSettings(DEFAULT_SETTINGS);
    onSettingsChange(DEFAULT_SETTINGS);
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            Video Editor
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Video ပုံစံနှင့် Effect များ ပြင်ဆင်ရန်
          </p>
        </div>

        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white"
        >
          Reset
        </button>
      </div>

      <div className="mt-5 space-y-5">
        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Crop Ratio
          </label>

          <select
            value={settings.cropRatio}
            onChange={(e) => update({ cropRatio: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
          >
            <option value="9:16">9:16 TikTok / Reels</option>
            <option value="16:9">16:9 YouTube</option>
            <option value="1:1">1:1 Square</option>
            <option value="4:5">4:5 Portrait</option>
            <option value="original">Original Ratio</option>
          </select>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-gray-400">Zoom</label>
            <span className="text-violet-400">
              {settings.zoom.toFixed(1)}x
            </span>
          </div>

          <input
            type="range"
            min="1"
            max="3"
            step="0.1"
            value={settings.zoom}
            onChange={(e) => update({ zoom: Number(e.target.value) })}
            className="w-full accent-violet-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Rotation
          </label>

          <div className="grid grid-cols-4 gap-2">
            {[0, 90, 180, 270].map((angle) => (
              <button
                key={angle}
                type="button"
                onClick={() => update({ rotation: angle })}
                className={`rounded-lg p-3 text-sm ${
                  settings.rotation === angle
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/5 text-gray-400'
                }`}
              >
                {angle}°
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-3 text-sm text-gray-400">Flip Video</p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                update({ flipHorizontal: !settings.flipHorizontal })
              }
              className={`rounded-lg p-3 text-sm ${
                settings.flipHorizontal
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/5 text-gray-300'
              }`}
            >
              ↔ Horizontal
            </button>

            <button
              type="button"
              onClick={() =>
                update({ flipVertical: !settings.flipVertical })
              }
              className={`rounded-lg p-3 text-sm ${
                settings.flipVertical
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/5 text-gray-300'
              }`}
            >
              ↕ Vertical
            </button>
          </div>
        </div>

        {[
          {
            label: 'Blur',
            key: 'blur' as const,
            min: 0,
            max: 10,
            suffix: 'px',
          },
          {
            label: 'Brightness',
            key: 'brightness' as const,
            min: 0,
            max: 200,
            suffix: '%',
          },
          {
            label: 'Contrast',
            key: 'contrast' as const,
            min: 0,
            max: 200,
            suffix: '%',
          },
        ].map((item) => (
          <div key={item.key}>
            <div className="mb-2 flex justify-between text-sm">
              <label className="text-gray-400">{item.label}</label>
              <span className="text-violet-400">
                {settings[item.key]}{item.suffix}
              </span>
            </div>

            <input
              type="range"
              min={item.min}
              max={item.max}
              value={settings[item.key]}
              onChange={(e) =>
                update({ [item.key]: Number(e.target.value) })
              }
              className="w-full accent-violet-500"
            />
          </div>
        ))}

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <label className="flex items-center justify-between gap-3">
            <span className="font-semibold text-white">
              Logo / Watermark
            </span>

            <input
              type="checkbox"
              checked={settings.watermarkEnabled}
              onChange={(e) =>
                update({ watermarkEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-violet-500"
            />
          </label>

          <input
            type="text"
            value={settings.watermark}
            onChange={(e) => update({ watermark: e.target.value })}
            placeholder="Enter channel name or watermark"
            disabled={!settings.watermarkEnabled}
            className="mt-3 w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white disabled:opacity-40"
          />
        </div>
      </div>

      <p className="mt-5 text-xs leading-5 text-gray-500">
        ဤ Panel သည် Editing Settings များကို စီစဉ်ပေးသည်။
        တကယ့် Video ပေါ် Effect သက်ရောက်ရန် Preview Renderer နှင့်
        FFmpeg Export Backend ချိတ်ဆက်ရန် လိုအပ်သည်။
      </p>
    </section>
  );
}
