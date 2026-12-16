
import { useEffect, useState } from 'react';

export interface VideoEffectsSettings {
  aspectRatio: 'platform' | '9:16' | '16:9' | '1:1' | '4:3' | 'custom';
  zoom: number;
  positionX: number;
  positionY: number;
  rotation: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  watermarkOpacity: number;
  logoEnabled: boolean;
  logoOpacity: number;
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

interface VideoEffectsPanelProps {
  initialSettings?: Partial<VideoEffectsSettings>;
  onSettingsChange?: (settings: VideoEffectsSettings) => void;
  onLogoFileChange?: (file: File | null) => void;
  videoSrc?: string;
  platformAspectRatio?: '9:16' | '16:9';
  subtitleCues?: Array<{ id: string; start: number; end: number; text: string }>;
  subtitleAppearance?: { fontSize: number; fontColor: string; background: boolean; position: 'top' | 'center' | 'bottom'; outline: boolean };
  onGoToProjects?: () => void;
  onGoToSubtitleEditor?: () => void;
}

const defaultSettings: VideoEffectsSettings = {
  aspectRatio: 'platform',
  zoom: 100,
  positionX: 0,
  positionY: 0,
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  watermarkEnabled: false,
  watermarkText: 'RecapForge',
  watermarkPosition: 'bottom-right',
  watermarkOpacity: 70,
  logoEnabled: false,
  logoOpacity: 85,
  logoPosition: 'bottom-right',
};

export default function VideoEffectsPanel({
  initialSettings = {},
  onSettingsChange,
  onLogoFileChange,
  videoSrc,
  platformAspectRatio = '16:9',
  subtitleCues = [],
  subtitleAppearance,
  onGoToProjects,
  onGoToSubtitleEditor,
}: VideoEffectsPanelProps) {
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('');
  const [playbackError, setPlaybackError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [naturalAspectRatio, setNaturalAspectRatio] = useState('16 / 9');
  const activeSubtitle = subtitleCues.find((cue) => currentTime >= cue.start && currentTime <= cue.end && cue.text.trim());

  useEffect(() => {
    return () => {
      if (logoPreviewUrl) URL.revokeObjectURL(logoPreviewUrl);
    };
  }, [logoPreviewUrl]);
  const [settings, setSettings] =
    useState<VideoEffectsSettings>(() => ({ ...defaultSettings, ...initialSettings }));

  const update = <K extends keyof VideoEffectsSettings>(
    key: K,
    value: VideoEffectsSettings[K]
  ) => {
    setSettings((previous) => {
      const updated = { ...previous, [key]: value };
      onSettingsChange?.(updated);
      return updated;
    });
  };

  const resetSettings = () => {
    setSettings(defaultSettings);
    onSettingsChange?.(defaultSettings);
  };

  const transform = [
    `scale(${settings.zoom / 100})`,
    `translate(${settings.positionX}px, ${settings.positionY}px)`,
    `rotate(${settings.rotation}deg)`,
    `scaleX(${settings.flipHorizontal ? -1 : 1})`,
    `scaleY(${settings.flipVertical ? -1 : 1})`,
  ].join(' ');

  const filter = [
    `brightness(${settings.brightness}%)`,
    `contrast(${settings.contrast}%)`,
    `saturate(${settings.saturation}%)`,
    `blur(${settings.blur}px)`,
  ].join(' ');

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Video Effects Studio</h2>
          <p className="mt-1 text-sm text-gray-400">
            Video Crop, Transform နှင့် Visual Effects များကို ပြင်ဆင်ပါ။
          </p>
        </div>

        <button
          type="button"
          onClick={resetSettings}
          className="rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5"
        >
          Reset All
        </button>
      </div>

      <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Live Video Preview</h3>
          <span className="text-xs text-gray-400">ပြင်ဆင်မှုများကို တိုက်ရိုက်ကြည့်ပါ</span>
        </div>
        <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-lg bg-black p-3">
          {videoSrc ? (
            <div
              className="relative mx-auto overflow-hidden bg-black"
              style={{
                width: settings.aspectRatio === '16:9' || (settings.aspectRatio === 'platform' && platformAspectRatio === '16:9') ? '100%' : 'min(100%, 280px)',
                aspectRatio:
                  settings.aspectRatio === '9:16' ? '9 / 16' :
                  settings.aspectRatio === '1:1' ? '1 / 1' :
                  settings.aspectRatio === '4:3' ? '4 / 3' :
                  settings.aspectRatio === 'custom' ? naturalAspectRatio : settings.aspectRatio === 'platform' ? (platformAspectRatio === '9:16' ? '9 / 16' : '16 / 9') : '16 / 9',
                maxHeight: 'min(65vh, 560px)'
              }}
            >
              <video
                key={videoSrc}
                src={videoSrc}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(event) => {
                  const video = event.currentTarget;
                  if (video.videoWidth > 0 && video.videoHeight > 0) setNaturalAspectRatio(`${video.videoWidth} / ${video.videoHeight}`);
                  setPlaybackError('');
                }}
                onCanPlay={() => setPlaybackError('')}
                onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                onError={(event) => {
                  const code = event.currentTarget.error?.code;
                  setPlaybackError(code === 4
                    ? 'ဒီ Video Format သို့မဟုတ် Codec ကို Android Chrome က မဖွင့်နိုင်ပါ။ MP4 (H.264 + AAC) အဖြစ် ပြောင်းပြီး ပြန်တင်ပါ။'
                    : code === 3
                      ? 'Video Decode မအောင်မြင်ပါ။ MP4 (H.264) ဖိုင်ကို ပြန်တင်ကြည့်ပါ။'
                      : 'Video ကို ဖွင့်မရပါ။ Project ထဲက Video ကို ပြန်တင်ကြည့်ပါ။');
                }}
                className="absolute inset-0 h-full w-full object-contain"
                style={{
                  filter,
                  transform,
                  transformOrigin: 'center center'
                }}
              />
              {activeSubtitle && (
                <div
                  className={`pointer-events-none absolute left-2 right-2 z-30 px-2 py-1 text-center font-semibold ${
                    subtitleAppearance?.position === 'top' ? 'top-3' :
                    subtitleAppearance?.position === 'center' ? 'top-1/2 -translate-y-1/2' : 'bottom-3'
                  }`}
                  style={{
                    color: subtitleAppearance?.fontColor || '#ffffff',
                    fontSize: `clamp(12px, ${Math.min(subtitleAppearance?.fontSize || 32, 42) / 3}vw, 28px)`,
                    background: subtitleAppearance?.background ? 'rgba(0,0,0,0.72)' : 'transparent',
                    textShadow: subtitleAppearance?.outline ? '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' : 'none',
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere'
                  }}
                >
                  {activeSubtitle.text}
                </div>
              )}
              {settings.watermarkEnabled && settings.watermarkText.trim() && (
                <span
                  className={`pointer-events-none absolute z-10 max-w-[80%] truncate text-xs font-bold text-white ${
                    settings.watermarkPosition === 'top-left' ? 'left-2 top-2' :
                    settings.watermarkPosition === 'top-right' ? 'right-2 top-2' :
                    settings.watermarkPosition === 'bottom-left' ? 'bottom-2 left-2' :
                    'bottom-2 right-2'
                  }`}
                  style={{ opacity: settings.watermarkOpacity / 100, textShadow: '0 1px 3px #000' }}
                >
                  {settings.watermarkText}
                </span>
              )}
              {settings.logoEnabled && logoPreviewUrl && (
                <img
                  src={logoPreviewUrl}
                  alt="Logo preview"
                  className={`pointer-events-none absolute z-20 max-h-[18%] max-w-[28%] object-contain ${
                    settings.logoPosition === 'top-left' ? 'left-2 top-2' :
                    settings.logoPosition === 'top-right' ? 'right-2 top-2' :
                    settings.logoPosition === 'bottom-left' ? 'bottom-2 left-2' :
                    'bottom-2 right-2'
                  }`}
                  style={{ opacity: settings.logoOpacity / 100 }}
                />
              )}
            </div>
          ) : (
            <div className="flex min-h-48 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 px-4 text-center text-sm text-gray-400">
              <span className="text-2xl">▶</span>
              <strong className="text-white">Video Preview မရသေးပါ</strong>
              <span>Project ထဲမှာ Video မတင်ရသေးတာ သို့မဟုတ် Page ပြန်ဖွင့်ထားတာကြောင့် ဖြစ်နိုင်ပါတယ်။</span>
              {onGoToProjects && <button type="button" onClick={onGoToProjects} className="mt-2 rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white">My Projects မှ Video ပြန်တင်ရန်</button>}
            </div>
          )}
        </div>
        {playbackError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{playbackError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500">Zoom၊ Position၊ Rotation၊ Flip၊ Brightness၊ Contrast၊ Saturation၊ Blur၊ Watermark၊ Logo နဲ့ လက်ရှိအချိန် Subtitle ကို Preview မှာ မြင်နိုင်ပါတယ်။</p>
          {onGoToSubtitleEditor && <button type="button" onClick={onGoToSubtitleEditor} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-purple-200 hover:bg-white/5">Subtitle ပြင်ရန် ({subtitleCues.length})</button>}
        </div>
      </div>

      <div className="space-y-3 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Crop & Aspect Ratio</h3>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(['platform', '9:16', '16:9', '1:1', '4:3', 'custom'] as const).map(
            (ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => update('aspectRatio', ratio)}
                className={`rounded-lg border px-3 py-3 text-sm ${
                  settings.aspectRatio === ratio
                    ? 'border-purple-500 bg-purple-500/20 text-purple-300'
                    : 'border-white/10 bg-black/20'
                }`}
              >
                {ratio === 'platform' ? 'Use Export Platform' : ratio === 'custom' ? 'Original Ratio' : ratio}
              </button>
            )
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Zoom & Position</h3>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Zoom</label>
            <span className="text-purple-300">{settings.zoom}%</span>
          </div>
          <input
            type="range"
            min="50"
            max="300"
            value={settings.zoom}
            onChange={(event) =>
              update('zoom', Number(event.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Horizontal Position</label>
            <span className="text-purple-300">{settings.positionX}px</span>
          </div>
          <input
            type="range"
            min="-200"
            max="200"
            value={settings.positionX}
            onChange={(event) =>
              update('positionX', Number(event.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Vertical Position</label>
            <span className="text-purple-300">{settings.positionY}px</span>
          </div>
          <input
            type="range"
            min="-200"
            max="200"
            value={settings.positionY}
            onChange={(event) =>
              update('positionY', Number(event.target.value))
            }
            className="w-full accent-purple-500"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Rotation & Flip</h3>

        <div className="grid grid-cols-4 gap-2">
          {([0, 90, 180, 270] as const).map((angle) => (
            <button
              key={angle}
              type="button"
              onClick={() => update('rotation', angle)}
              className={`rounded-lg border py-3 text-sm ${
                settings.rotation === angle
                  ? 'border-purple-500 bg-purple-500/20'
                  : 'border-white/10'
              }`}
            >
              {angle}°
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between text-sm">
          Flip Horizontal
          <input
            type="checkbox"
            checked={settings.flipHorizontal}
            onChange={(event) =>
              update('flipHorizontal', event.target.checked)
            }
            className="accent-purple-500"
          />
        </label>

        <label className="flex items-center justify-between text-sm">
          Flip Vertical
          <input
            type="checkbox"
            checked={settings.flipVertical}
            onChange={(event) =>
              update('flipVertical', event.target.checked)
            }
            className="accent-purple-500"
          />
        </label>
      </div>

      <div className="space-y-4 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Color & Visual Effects</h3>

        {([
          ['brightness', 'Brightness', 0, 200],
          ['contrast', 'Contrast', 0, 200],
          ['saturation', 'Saturation', 0, 200],
          ['blur', 'Blur', 0, 20],
        ] as const).map(([key, label, min, max]) => (
          <div key={key}>
            <div className="mb-2 flex justify-between text-sm">
              <label>{label}</label>
              <span className="text-purple-300">
                {settings[key]}{key === 'blur' ? 'px' : '%'}
              </span>
            </div>

            <input
              type="range"
              min={min}
              max={max}
              value={settings[key]}
              onChange={(event) =>
                update(key, Number(event.target.value))
              }
              className="w-full accent-purple-500"
            />
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Logo & Watermark</h3>

        <label className="flex items-center justify-between text-sm">
          Enable Watermark
          <input
            type="checkbox"
            checked={settings.watermarkEnabled}
            onChange={(event) =>
              update('watermarkEnabled', event.target.checked)
            }
            className="accent-purple-500"
          />
        </label>

        {settings.watermarkEnabled && (
          <>
            <input
              value={settings.watermarkText}
              onChange={(event) =>
                update('watermarkText', event.target.value)
              }
              placeholder="Watermark Text"
              className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm"
            />

            <div>
              <label className="mb-2 block text-xs text-gray-400">
                Watermark Position
              </label>
              <select
                value={settings.watermarkPosition}
                onChange={(event) =>
                  update(
                    'watermarkPosition',
                    event.target.value as VideoEffectsSettings['watermarkPosition']
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-[#191925] p-3 text-sm"
              >
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>

            <div>
              <div className="mb-2 flex justify-between text-sm">
                <label>Watermark Opacity</label>
                <span className="text-purple-300">
                  {settings.watermarkOpacity}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.watermarkOpacity}
                onChange={(event) =>
                  update('watermarkOpacity', Number(event.target.value))
                }
                className="w-full accent-purple-500"
              />
            </div>
          </>
        )}
      </div>

      <div className="space-y-4 rounded-xl bg-white/5 p-4">
        <h3 className="font-semibold">Image Logo Overlay</h3>
        <label className="flex items-center justify-between text-sm">
          Enable Image Logo
          <input type="checkbox" checked={settings.logoEnabled}
            onChange={(event) => update('logoEnabled', event.target.checked)}
            className="accent-purple-500" />
        </label>
        <div className="space-y-3">
          <label className="block text-sm text-gray-300">Logo Image (PNG / JPG / WebP)</label>
          <input type="file" accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              onLogoFileChange?.(file);
              setLogoPreviewUrl((previous) => {
                if (previous) URL.revokeObjectURL(previous);
                return file ? URL.createObjectURL(file) : '';
              });
            }}
            className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-purple-600 file:px-3 file:py-2 file:text-white" />
          <p className="text-xs text-gray-500">အများဆုံး 20MB။ Transparent PNG Logo ကို အသုံးပြုရန် အကြံပြုပါတယ်။</p>
        </div>
        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Logo Opacity</label>
            <span className="text-purple-300">{settings.logoOpacity}%</span>
          </div>
          <input type="range" min="0" max="100" value={settings.logoOpacity}
            onChange={(event) => update('logoOpacity', Number(event.target.value))}
            className="w-full accent-purple-500" />
        </div>
        <div>
          <label className="mb-2 block text-xs text-gray-400">Logo Position</label>
          <select value={settings.logoPosition}
            onChange={(event) => update('logoPosition', event.target.value as VideoEffectsSettings['logoPosition'])}
            className="w-full rounded-lg border border-white/10 bg-[#191925] p-3 text-sm">
            <option value="top-left">Top Left</option>
            <option value="top-right">Top Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-right">Bottom Right</option>
          </select>
        </div>
      </div>

      <p className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs leading-6 text-yellow-200">
        Export လုပ်ရာတွင် Brightness၊ Contrast၊ Saturation၊ Blur၊ Rotation၊
        Flip၊ Zoom၊ Position X/Y၊ Text Watermark နှင့် ရွေးချယ်ထားသော Image Logo Overlay တို့ကို FFmpeg က အသုံးပြုပါမယ်။
        Subtitle၊ TTS နှင့် BGM ကိုလည်း Export ထဲ ချိတ်ထားပါတယ်။ Logo ပုံအတွက် PNG, JPG သို့မဟုတ် WebP ကို ရွေးပါ။
        Myanmar Watermark အတွက် Backend မှာ Noto Sans Myanmar Font လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
