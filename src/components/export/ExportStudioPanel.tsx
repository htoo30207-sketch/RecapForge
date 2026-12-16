
import { useState } from 'react';

export interface ExportSettings {
  platform: 'youtube' | 'tiktok' | 'shorts' | 'custom';
  resolution: '720p' | '1080p';
  format: 'mp4' | 'webm';
  duration: number;
  includeSubtitles: boolean;
  includeVoice: boolean;
  includeMusic: boolean;
  musicVolume: number;
  quality: 'standard' | 'high';
}

interface ExportStudioPanelProps {
  onExport: (settings: ExportSettings) => void;
  onMusicFileChange?: (file: File | null) => void;
  onSettingsChange?: (settings: ExportSettings) => void;
  initialSettings?: Partial<ExportSettings>;
  isExporting?: boolean;
}

const DEFAULT_SETTINGS: ExportSettings = {
  platform: 'youtube',
  resolution: '1080p',
  format: 'mp4',
  duration: 5,
  includeSubtitles: true,
  includeVoice: true,
  includeMusic: false,
  musicVolume: 15,
  quality: 'high',
};

export default function ExportStudioPanel({
  onExport,
  onMusicFileChange,
  onSettingsChange,
  initialSettings = {},
  isExporting = false,
}: ExportStudioPanelProps) {
  const [settings, setSettings] = useState<ExportSettings>(() => ({ ...DEFAULT_SETTINGS, ...initialSettings }));

  const update = (changes: Partial<ExportSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    onSettingsChange?.(next);
  };

  const presets = [
    { id: 'youtube', name: 'YouTube', ratio: '16:9' },
    { id: 'tiktok', name: 'TikTok', ratio: '9:16' },
    { id: 'shorts', name: 'YouTube Shorts', ratio: '9:16' },
    { id: 'custom', name: 'Custom', ratio: 'Custom' },
  ] as const;

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <h2 className="text-lg font-bold text-white">
        Export Studio
      </h2>

      <p className="mt-1 text-sm text-gray-400">
        Resolution၊ ကြာချိန်နဲ့ ဖိုင်အမျိုးအစားကို ရွေးပါ။ Ratio ကို Video Editor မှာ သတ်မှတ်ပါ။
      </p>

      <div className="mt-5">
        <label className="mb-3 block text-sm text-gray-400">
          Platform Preset
        </label>

        <div className="grid grid-cols-2 gap-3">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => update({ platform: preset.id })}
              className={`rounded-xl border p-4 text-left ${
                settings.platform === preset.id
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <p className="font-semibold text-white">
                {preset.name}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {preset.ratio}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Resolution
          </label>
          <select
            value={settings.resolution}
            onChange={(e) =>
              update({ resolution: e.target.value as '720p' | '1080p' })
            }
            className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
          >
            <option value="720p">720p HD</option>
            <option value="1080p">1080p Full HD</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Format
          </label>
          <select
            value={settings.format}
            onChange={(e) =>
              update({ format: e.target.value as 'mp4' | 'webm' })
            }
            className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
          >
            <option value="mp4">MP4</option>
            <option value="webm">WebM</option>
          </select>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex justify-between text-sm">
          <label className="text-gray-400">Video Duration</label>
          <span className="text-violet-400">
            {settings.duration} Minutes
          </span>
        </div>

        <input
          type="range"
          min="1"
          max="10"
          value={settings.duration}
          onChange={(e) =>
            update({ duration: Number(e.target.value) })
          }
          className="w-full accent-violet-500"
        />
      </div>

      <div className="mt-5">
        <label className="mb-2 block text-sm text-gray-400">
          Export Quality
        </label>

        <select
          value={settings.quality}
          onChange={(e) =>
            update({ quality: e.target.value as 'standard' | 'high' })
          }
          className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
        >
          <option value="standard">Standard Quality</option>
          <option value="high">High Quality</option>
        </select>
      </div>

      <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <h3 className="mb-4 font-semibold text-white">
          Export Options
        </h3>

        {[
          { key: 'includeSubtitles' as const, label: 'Include Subtitles', default: true },
          { key: 'includeVoice' as const, label: 'Include Voice', default: true },
          { key: 'includeMusic' as const, label: 'Background Music', default: false },
        ].map((item) => (
          <label
            key={item.key}
            className="mb-3 flex items-center justify-between text-sm text-gray-300 last:mb-0"
          >
            {item.label}
            <input
              type="checkbox"
              checked={settings[item.key]}
              onChange={(e) =>
                update({ [item.key]: e.target.checked })
              }
              className="h-5 w-5 accent-violet-500"
            />
          </label>
        ))}
        {settings.includeMusic && (
          <div className="mt-4 space-y-3">
            <label className="mb-2 block text-sm text-gray-400">Background Music File</label>
            <input
              type="file"
              accept="audio/*"
              onChange={(event) => onMusicFileChange?.(event.target.files?.[0] || null)}
              className="w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-gray-300 file:mr-3 file:rounded-md file:border-0 file:bg-violet-600 file:px-3 file:py-2 file:text-white"
            />
            <div>
              <div className="mb-2 flex justify-between text-sm">
                <label className="text-gray-400">Background Music Volume</label>
                <span className="text-violet-400">{settings.musicVolume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={settings.musicVolume}
                onChange={(event) => update({ musicVolume: Number(event.target.value) })}
                className="w-full accent-violet-500"
                aria-label="Background Music Volume"
              />
              <p className="mt-1 text-xs text-gray-500">Narration ရှိနေချိန်မှာ BGM ကို အလိုအလျောက် လျှော့ပေးပါမယ်။</p>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onExport(settings)}
        disabled={isExporting}
        className="mt-6 w-full rounded-xl bg-violet-600 p-4 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
      >
        {isExporting ? 'Exporting Video...' : 'Export Final Video'}
      </button>

      <p className="mt-4 text-xs leading-5 text-gray-500">
        FFmpeg Backend က မူရင်း Video ကို ရွေးထားသော ကြာချိန်၊ Resolution နှင့် Ratio အတိုင်း Render လုပ်ပေးပါမယ်။
        Subtitle Burn-in ကို ချိတ်ဆက်ထားပြီး Backend FFmpeg တွင် libass နှင့် Noto Sans Myanmar Font ရှိရန် လိုအပ်ပါတယ်။
        TTS နှင့် ရွေးထားသော Background Music ကို Export ထဲ ပေါင်းစပ်နိုင်ပါတယ်။
      </p>
    </section>
  );
}
