
import { useState } from 'react';
import { MYANMAR_VOICES } from '../../../voice/TTSVoicePanel';
import { useVoiceProviderStatus } from '../../../voice/useVoiceProviderStatus';

export type RecapSettings = {
  scriptStyle: string;
  voiceTone: string;
  voice: string;
  hookEnabled: boolean;
  hookDuration: number;
  bgmEnabled: boolean;
  exportResolution: string;
  exportFormat: string;
  exportDuration: number;
};

type Props = {
  initialSettings?: Partial<RecapSettings>;
  onSave?: (settings: RecapSettings) => void;
};

const defaults: RecapSettings = {
  scriptStyle: 'Direct Narration',
  voiceTone: 'deep',
  voice: 'my-MM-ThihaNeural',
  hookEnabled: true,
  hookDuration: 10,
  bgmEnabled: false,
  exportResolution: '720p',
  exportFormat: 'MP4',
  exportDuration: 5,
};

const scriptStyles = [
  'Direct Narration',
  'Storytelling',
  'Cinematic',
  'Suspense',
  'Emotional',
  'Action',
  'Comedy',
  'Professional Recap',
  'TikTok Viral Style',
];

export default function RecapSettingsPanel({
  initialSettings = {},
  onSave,
}: Props) {
  const { loaded: voiceStatusLoaded, isVoiceAvailable } = useVoiceProviderStatus();
  const [settings, setSettings] = useState<RecapSettings>({
    ...defaults,
    ...initialSettings,
  });

  function update<K extends keyof RecapSettings>(
    key: K,
    value: RecapSettings[K]
  ) {
    setSettings(previous => ({
      ...previous,
      [key]: value,
    }));
  }

  function saveSettings() {
    onSave?.(settings);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <p className="text-xs uppercase tracking-widest text-purple-400">
          Studio Configuration
        </p>
        <h2 className="mt-1 text-xl font-bold">Recap Settings</h2>
        <p className="mt-1 text-sm text-gray-400">
          Movie Recap ထုတ်လုပ်မှုအတွက် Default Settings များ
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Script Style</label>
        <select
          value={settings.scriptStyle}
          onChange={e => update('scriptStyle', e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          {scriptStyles.map(style => (
            <option key={style} value={style}>{style}</option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Voice Tone</label>
        <select
          value={settings.voiceTone}
          onChange={e => update('voiceTone', e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          <option value="deep">Deep</option>
          <option value="sad">Sad</option>
          <option value="angry">Angry</option>
          <option value="calm">Calm</option>
          <option value="excited">Excited</option>
        </select>
        <p className="text-xs text-gray-500">
          Voice Tone သည် Script Style နှင့် သီးခြားဖြစ်သည်။
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Myanmar TTS Voice</label>
        <select
          value={settings.voice}
          onChange={e => update('voice', e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          {MYANMAR_VOICES.map((voice) => (
            <option key={voice.id} value={voice.id} disabled={!isVoiceAvailable(voice.id)}>
              {voice.name} — {voice.character} · {voice.provider}{isVoiceAvailable(voice.id) ? '' : ' (Setup လိုအပ်)'}
            </option>
          ))}
        </select>
        {!voiceStatusLoaded && <p className="text-xs text-gray-500">Voice Provider အခြေအနေ စစ်ဆေးနေပါတယ်။</p>}
      </div>

      <div className="rounded-xl border border-white/10 p-4">
        <label className="flex items-center justify-between gap-3">
          <span className="font-medium">Opening Hook</span>
          <input
            type="checkbox"
            checked={settings.hookEnabled}
            onChange={e => update('hookEnabled', e.target.checked)}
            className="h-5 w-5 accent-purple-500"
          />
        </label>

        {settings.hookEnabled && (
          <div className="mt-4 space-y-2">
            <label className="text-sm text-gray-400">
              Hook Duration: {settings.hookDuration} seconds
            </label>
            <input
              type="range"
              min="5"
              max="15"
              value={settings.hookDuration}
              onChange={e => update('hookDuration', Number(e.target.value))}
              className="w-full accent-purple-500"
            />
          </div>
        )}
      </div>

      <div className="rounded-xl border border-white/10 p-4">
        <label className="flex items-center justify-between gap-3">
          <span className="font-medium">Background Music</span>
          <input
            type="checkbox"
            checked={settings.bgmEnabled}
            onChange={e => update('bgmEnabled', e.target.checked)}
            className="h-5 w-5 accent-purple-500"
          />
        </label>
        <p className="mt-2 text-xs text-gray-500">
          Default အနေနဲ့ OFF ထားပါတယ်။
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <label className="text-sm">Resolution</label>
          <select
            value={settings.exportResolution}
            onChange={e => update('exportResolution', e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
          >
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-sm">Format</label>
          <select
            value={settings.exportFormat}
            onChange={e => update('exportFormat', e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
          >
            <option value="MP4">MP4</option>
            <option value="WebM">WebM</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm">
          Export Duration: {settings.exportDuration} minutes
        </label>
        <input
          type="range"
          min="1"
          max="10"
          value={settings.exportDuration}
          onChange={e => update('exportDuration', Number(e.target.value))}
          className="w-full accent-purple-500"
        />
      </div>

      <button
        type="button"
        onClick={saveSettings}
        className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold hover:bg-purple-500"
      >
        Save Settings
      </button>
    </section>
  );
}
