
import { useEffect, useState } from 'react';

export interface AudioSettings {
  musicEnabled: boolean;
  musicVolume: number;
  voiceVolume: number;
  fadeIn: number;
  fadeOut: number;
  duckingEnabled: boolean;
}

interface AudioStudioPanelProps {
  onSettingsChange?: (settings: AudioSettings) => void;
}

export default function AudioStudioPanel({
  onSettingsChange,
}: AudioStudioPanelProps) {
  const [settings, setSettings] = useState<AudioSettings>({
    musicEnabled: false,
    musicVolume: 20,
    voiceVolume: 100,
    fadeIn: 2,
    fadeOut: 3,
    duckingEnabled: true,
  });

  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [musicUrl, setMusicUrl] = useState('');

  useEffect(() => {
    if (!musicUrl) return;

    return () => URL.revokeObjectURL(musicUrl);
  }, [musicUrl]);

  const updateSetting = <K extends keyof AudioSettings>(
    key: K,
    value: AudioSettings[K]
  ) => {
    setSettings((previous) => {
      const updated = { ...previous, [key]: value };
      onSettingsChange?.(updated);
      return updated;
    });
  };

  const handleMusicUpload = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('audio/')) {
      alert('Audio ဖိုင်ကိုသာ ရွေးချယ်ပါ။');
      event.target.value = '';
      return;
    }

    if (musicUrl) URL.revokeObjectURL(musicUrl);

    setMusicFile(file);
    setMusicUrl(URL.createObjectURL(file));
  };

  const removeMusic = () => {
    if (musicUrl) URL.revokeObjectURL(musicUrl);
    setMusicFile(null);
    setMusicUrl('');
  };

  return (
    <section className="space-y-6 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Audio Studio</h2>
          <p className="mt-1 text-sm text-gray-400">
            Background Music နှင့် Voice အသံများကို စီမံပါ။
          </p>
        </div>

        <span className="rounded-full bg-purple-500/15 px-3 py-1 text-xs text-purple-300">
          AUDIO CONTROL
        </span>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-4">
        <div>
          <h3 className="font-semibold">Background Music</h3>
          <p className="text-xs text-gray-400">
            နောက်ခံတေးဂီတ အသုံးပြုမလား။
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            updateSetting('musicEnabled', !settings.musicEnabled)
          }
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            settings.musicEnabled
              ? 'bg-green-500 text-white'
              : 'bg-gray-700 text-gray-300'
          }`}
        >
          {settings.musicEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="font-semibold">Background Music File</h3>
          <p className="text-xs text-gray-400">
            ကိုယ်ပိုင် Audio ဖိုင်တင်နိုင်ပါတယ်။
          </p>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/20 bg-white/5 p-6 text-center hover:border-purple-400">
          <span className="text-3xl">🎵</span>
          <span className="mt-2 text-sm font-semibold">
            Audio ဖိုင်ရွေးရန်
          </span>
          <span className="mt-1 text-xs text-gray-400">
            MP3, WAV, AAC, M4A စသည်
          </span>
          <input
            type="file"
            accept="audio/*"
            onChange={handleMusicUpload}
            className="hidden"
          />
        </label>

        {musicFile && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {musicFile.name}
                </p>
                <p className="text-xs text-gray-400">
                  {(musicFile.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>

              <button
                type="button"
                onClick={removeMusic}
                className="rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-300"
              >
                ဖယ်ရှားရန်
              </button>
            </div>

            {musicUrl && (
              <audio
                controls
                src={musicUrl}
                className="mt-3 w-full"
              />
            )}
          </div>
        )}
      </div>

      <div className="space-y-5 rounded-xl border border-white/10 bg-white/5 p-4">
        <h3 className="font-semibold">Volume Control</h3>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Background Music Volume</label>
            <span className="text-purple-300">
              {settings.musicVolume}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={settings.musicVolume}
            onChange={(e) =>
              updateSetting('musicVolume', Number(e.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Voice Volume</label>
            <span className="text-purple-300">
              {settings.voiceVolume}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="150"
            value={settings.voiceVolume}
            onChange={(e) =>
              updateSetting('voiceVolume', Number(e.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4">
        <h3 className="font-semibold">Fade Settings</h3>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Fade In</label>
            <span className="text-purple-300">
              {settings.fadeIn} sec
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="10"
            value={settings.fadeIn}
            onChange={(e) =>
              updateSetting('fadeIn', Number(e.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Fade Out</label>
            <span className="text-purple-300">
              {settings.fadeOut} sec
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="10"
            value={settings.fadeOut}
            onChange={(e) =>
              updateSetting('fadeOut', Number(e.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-4">
        <div>
          <h3 className="font-semibold">Voice Ducking</h3>
          <p className="text-xs text-gray-400">
            Narration ပြောနေချိန် BGM အသံလျှော့ရန်။
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            updateSetting(
              'duckingEnabled',
              !settings.duckingEnabled
            )
          }
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            settings.duckingEnabled
              ? 'bg-green-500 text-white'
              : 'bg-gray-700 text-gray-300'
          }`}
        >
          {settings.duckingEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs leading-6 text-yellow-200">
        မှတ်ချက်။ လက်ရှိမှာ Audio ဖိုင်ရွေးချယ်ခြင်း၊ Preview နားထောင်ခြင်းနှင့်
        Setting များပြင်ဆင်ခြင်းကိုသာ လုပ်ဆောင်နိုင်ပါတယ်။ Video ထဲမှာ
        Voice နဲ့ BGM ကို အမှန်တကယ်ပေါင်းစပ်ပြီး Export လုပ်ဖို့
        FFmpeg Backend ချိတ်ဆက်ရန် လိုအပ်ပါတယ်။
      </div>
    </section>
  );
}
