
import { useEffect, useState } from 'react';

export const MYANMAR_VOICES = [
  { id: 'my-MM-ThihaNeural', name: 'Thiha', gender: 'Burmese Male', provider: 'Microsoft Edge TTS' },
  { id: 'my-MM-NilarNeural', name: 'Nilar', gender: 'Burmese Female', provider: 'Microsoft Edge TTS' },
  { id: 'Charon', name: 'Charon', gender: 'Deep Male', provider: 'Gemini 3.8 Flash TTS' },
  { id: 'Kore', name: 'Kore', gender: 'Female', provider: 'Gemini 3.8 Flash TTS' },
  { id: 'Fenrir', name: 'Fenrir', gender: 'Intense Male', provider: 'Gemini 3.8 Flash TTS' },
  { id: 'Puck', name: 'Puck', gender: 'Energetic Male', provider: 'Gemini 3.8 Flash TTS' },
] as const;

interface TTSVoicePanelProps {
  onGenerate: (settings: {
    voice: string;
    rate: number;
    pitch: number;
    volume: number;
    text: string;
  }) => void | Promise<void>;
  isGenerating?: boolean;
  progress?: number;
  initialText?: string;
}

export default function TTSVoicePanel({
  onGenerate,
  isGenerating = false,
  progress = 0,
  initialText = '',
}: TTSVoicePanelProps) {
  const [voice, setVoice] = useState<string>(MYANMAR_VOICES[0].id);
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [volume, setVolume] = useState(100);
  const [text, setText] = useState(initialText);

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  const handleGenerate = async () => {
    if (!text.trim()) {
      alert('အသံထုတ်ရန် စာသားထည့်ပါ။');
      return;
    }

    await onGenerate({ voice, rate, pitch, volume, text });
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <h2 className="text-lg font-bold text-white">
        Myanmar AI Voice Studio
      </h2>
      <p className="mt-1 text-sm text-gray-400">
        မြန်မာဘာသာ Recap အသံထုတ်ရန်
      </p>

      <div className="mt-5 space-y-4">
        {isGenerating && (
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4" role="status" aria-live="polite">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-white">မြန်မာအသံ ထုတ်လုပ်နေပါတယ်</span>
              <span className="font-bold tabular-nums text-violet-300">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-violet-500 transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-gray-400">
              {progress < 15 ? 'စာသားနှင့် အသံဆက်တင်များ ပြင်ဆင်နေပါတယ်။' : progress < 90 ? 'AI Voice က အသံဖိုင် ထုတ်လုပ်နေပါတယ်။' : 'MP3 ဖိုင်ကို အပြီးသတ် လက်ခံရရှိဖို့ စောင့်နေပါတယ်။'}
            </p>
            <p className="mt-1 text-[11px] text-gray-500">ရာခိုင်နှုန်းသည် စောင့်ဆိုင်းချိန်အပေါ် အခြေခံသည့် ခန့်မှန်းချက်ဖြစ်ပြီး MP3 အပြည့်ရရှိမှသာ ၁၀၀% ဖြစ်ပါမယ်။</p>
          </div>
        )}

        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Myanmar Voice
          </label>

          <select
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
          >
            {MYANMAR_VOICES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {item.gender} · {item.provider}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-gray-400">Speaking Rate</label>
            <span className="text-violet-400">{rate.toFixed(2)}x</span>
          </div>

          <input
            type="range"
            min="0.75"
            max="1.5"
            step="0.05"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-gray-400">Pitch</label>
            <span className="text-violet-400">{pitch}</span>
          </div>

          <input
            type="range"
            min="-20"
            max="20"
            value={pitch}
            onChange={(e) => setPitch(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-gray-400">Volume</label>
            <span className="text-violet-400">{volume}%</span>
          </div>

          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm text-gray-400">
            Recap Script
          </label>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            placeholder="မြန်မာဘာသာ Recap Script ထည့်ပါ..."
            className="w-full rounded-xl border border-white/10 bg-[#09090f] p-4 text-sm text-white outline-none focus:border-violet-500"
          />
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating || !text.trim()}
          className="w-full rounded-xl bg-violet-600 p-4 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {isGenerating ? 'Generating Voice...' : 'Generate Myanmar Voice'}
        </button>
      </div>

      <p className="mt-4 text-xs leading-5 text-gray-500">
        Thiha နှင့် Nilar ကို Microsoft Edge TTS မှ MP3 ထုတ်ပေးပါမယ်။ Charon, Kore, Fenrir နှင့် Puck ကို Gemini 3.8 Flash TTS မှ ထုတ်ပေးပါမယ်။ Gemini အသံများအတွက် Backend တွင် Google Cloud Service Account ချိတ်ဆက်ထားရန် လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
