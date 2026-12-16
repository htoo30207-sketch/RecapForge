
import { useEffect, useMemo, useState } from 'react';

export const MYANMAR_VOICES = [
  { id: 'my-MM-ThihaNeural', name: 'Thiha', character: 'မြန်မာအမျိုးသား', gender: 'Male', provider: 'Microsoft Edge TTS', providerKey: 'edge' },
  { id: 'my-MM-NilarNeural', name: 'Nilar', character: 'မြန်မာအမျိုးသမီး', gender: 'Female', provider: 'Microsoft Edge TTS', providerKey: 'edge' },
  { id: 'Achernar', name: 'Achernar', character: 'Soft', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Achird', name: 'Achird', character: 'Friendly', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Algenib', name: 'Algenib', character: 'Gravelly', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Algieba', name: 'Algieba', character: 'Smooth', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Alnilam', name: 'Alnilam', character: 'Firm', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Aoede', name: 'Aoede', character: 'Breezy', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Autonoe', name: 'Autonoe', character: 'Bright', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Callirrhoe', name: 'Callirrhoe', character: 'Easy-going', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Charon', name: 'Charon', character: 'Informative', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Despina', name: 'Despina', character: 'Smooth', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Enceladus', name: 'Enceladus', character: 'Breathy', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Erinome', name: 'Erinome', character: 'Clear', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Fenrir', name: 'Fenrir', character: 'Excitable', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Gacrux', name: 'Gacrux', character: 'Mature', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Iapetus', name: 'Iapetus', character: 'Clear', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Kore', name: 'Kore', character: 'Firm', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Laomedeia', name: 'Laomedeia', character: 'Upbeat', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Leda', name: 'Leda', character: 'Youthful', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Orus', name: 'Orus', character: 'Firm', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Puck', name: 'Puck', character: 'Upbeat', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Pulcherrima', name: 'Pulcherrima', character: 'Forward', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Rasalgethi', name: 'Rasalgethi', character: 'Informative', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Sadachbia', name: 'Sadachbia', character: 'Lively', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Sadaltager', name: 'Sadaltager', character: 'Knowledgeable', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Schedar', name: 'Schedar', character: 'Even', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Sulafat', name: 'Sulafat', character: 'Warm', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Umbriel', name: 'Umbriel', character: 'Easy-going', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Vindemiatrix', name: 'Vindemiatrix', character: 'Gentle', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Zephyr', name: 'Zephyr', character: 'Bright', gender: 'Female', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
  { id: 'Zubenelgenubi', name: 'Zubenelgenubi', character: 'Casual', gender: 'Male', provider: 'Gemini 3.8 Flash TTS', providerKey: 'gemini' },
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
  apiUrl?: string;
  voice?: string;
  onVoiceChange?: (voice: string) => void;
}

type VoiceProviderStatus = { edge?: { configured?: boolean }; gemini?: { configured?: boolean; voices?: string[] } };

export default function TTSVoicePanel({
  onGenerate,
  isGenerating = false,
  progress = 0,
  initialText = '',
  apiUrl = '',
  voice: selectedVoice,
  onVoiceChange,
}: TTSVoicePanelProps) {
  const [localVoice, setLocalVoice] = useState<string>(selectedVoice || MYANMAR_VOICES[0].id);
  const voice = selectedVoice || localVoice;
  const changeVoice = (nextVoice: string) => {
    setLocalVoice(nextVoice);
    onVoiceChange?.(nextVoice);
  };
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [volume, setVolume] = useState(100);
  const [text, setText] = useState(initialText);
  const [providerStatus, setProviderStatus] = useState<VoiceProviderStatus>({});
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewError, setPreviewError] = useState('');

  const edgeAvailable = statusLoaded && providerStatus.edge?.configured === true;
  const geminiVoiceIds = providerStatus.gemini?.voices || [];
  const geminiAvailable = statusLoaded && providerStatus.gemini?.configured === true && geminiVoiceIds.length > 0;
  const availableVoices = useMemo(
    () => MYANMAR_VOICES.filter((item) => item.providerKey === 'edge'
      ? edgeAvailable
      : geminiAvailable && geminiVoiceIds.includes(item.id)),
    [edgeAvailable, geminiAvailable, geminiVoiceIds]
  );

  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}/api/voice/status`, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(async (response) => { if (!response.ok) throw new Error('Voice status unavailable'); return response.json(); })
      .then((data) => { if (active) setProviderStatus(data.providers || {}); })
      .catch(() => { if (active) setProviderStatus({}); })
      .finally(() => { if (active) setStatusLoaded(true); });
    return () => { active = false; };
  }, [apiUrl]);

  useEffect(() => {
    if (!statusLoaded) return;
    if (!availableVoices.some((item) => item.id === voice)) changeVoice('my-MM-ThihaNeural');
  }, [availableVoices, statusLoaded, voice]);

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const previewVoice = async () => {
    if (voice.startsWith('my-MM-') ? !edgeAvailable : !geminiAvailable) return;
    setPreviewing(true);
    setPreviewError('');
    try {
      const response = await fetch(`${apiUrl}/api/voice/generate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice,
          rate,
          pitch,
          volume,
          text: 'ဒီဇာတ်လမ်းမှာ မထင်မှတ်ထားတဲ့ အဖြစ်အပျက်တစ်ခု ဖြစ်လာခဲ့ပါတယ်။'
        })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `အသံစမ်းသပ်မှု မအောင်မြင်ပါ။ HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (!blob.size || !(blob.type || '').includes('audio/')) throw new Error('Preview အသံဖိုင် မှန်ကန်မှုမရှိပါ။');
      const nextUrl = URL.createObjectURL(blob);
      setPreviewUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : 'အသံစမ်းသပ်မှု မအောင်မြင်ပါ။');
    } finally {
      setPreviewing(false);
    }
  };

  const handleGenerate = async () => {
    if (!text.trim()) {
      alert('အသံထုတ်ရန် စာသားထည့်ပါ။');
      return;
    }

    if (voice.startsWith('my-MM-') ? !edgeAvailable : !geminiAvailable) {
      alert('ဒီ Voice Provider ကို Backend မှာ မဖွင့်ရသေးပါ။');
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
            onChange={(e) => changeVoice(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white"
          >
            <optgroup label="Microsoft Edge TTS — မြန်မာအသံ">
              {MYANMAR_VOICES.filter((item) => item.providerKey === 'edge').map((item) => <option key={item.id} value={item.id}>{item.name} — {item.character}</option>)}
            </optgroup>
            <optgroup label={geminiAvailable ? 'Gemini 3.8 Flash TTS — အသံ ၃၀ မျိုး' : 'Gemini 3.8 Flash TTS — Backend Setup လိုအပ်'}>
              {MYANMAR_VOICES.filter((item) => item.providerKey === 'gemini').map((item) => <option key={item.id} value={item.id} disabled={!geminiVoiceIds.includes(item.id) || !geminiAvailable}>{item.name} — {item.character} · {item.gender}</option>)}
            </optgroup>
          </select>
          <button type="button" onClick={previewVoice} disabled={previewing || isGenerating || (voice.startsWith('my-MM-') ? !edgeAvailable : !geminiAvailable)} className="mt-2 w-full rounded-lg border border-violet-500/40 px-3 py-2 text-sm font-medium text-violet-300 disabled:opacity-50">
            {previewing ? 'အသံစမ်းထုတ်နေပါတယ်...' : 'ရွေးထားတဲ့အသံကို စမ်းနားထောင်မယ်'}
          </button>
          {previewUrl && <audio controls preload="none" src={previewUrl} className="mt-2 w-full" />}
          {previewError && <p role="alert" className="mt-2 text-xs text-red-300">{previewError}</p>}
          <p className="mt-2 text-xs text-gray-500">{!statusLoaded ? 'Voice Provider အခြေအနေ စစ်ဆေးနေပါတယ်။' : !providerStatus.edge?.configured ? 'Voice Provider အခြေအနေကို မရရှိပါ။ ပြန်လည်ဝင်ရောက်ပြီး စမ်းကြည့်ပါ။' : geminiAvailable ? 'Edge မြန်မာအသံ ၂ မျိုးနှင့် Gemini Prebuilt အသံ ၃၀ မျိုးအတွက် API Key ချိတ်ဆက်ထားပါတယ်။ အသုံးပြုနိုင်မှုသည် Google API quota နှင့် account permission ပေါ်မူတည်ပါတယ်။' : 'လက်ရှိ Edge မြန်မာအသံ ၂ မျိုးသာ ချိတ်ဆက်ထားပါတယ်။ Gemini အသံ ၃၀ မျိုးဖွင့်ရန် Render တွင် GEMINI_API_KEY လိုအပ်ပါတယ်။'}</p>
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
          disabled={isGenerating || !text.trim() || (voice.startsWith('my-MM-') ? !edgeAvailable : !geminiAvailable)}
          className="w-full rounded-xl bg-violet-600 p-4 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {isGenerating ? 'Generating Voice...' : 'Generate Myanmar Voice'}
        </button>
      </div>

      <p className="mt-4 text-xs leading-5 text-gray-500">
        Thiha နှင့် Nilar ကို Microsoft Edge TTS မှ MP3 ထုတ်ပေးပါမယ်။ Gemini Prebuilt Voice ၃၀ မျိုးကို Google Cloud Vertex AI TTS မှ ထုတ်ပေးနိုင်ပါတယ်။ Gemini အသံများအတွက် Google Cloud Service Account နှင့် Vertex AI API ခွင့်ပြုချက် လိုအပ်ပြီး အသုံးပြုနိုင်သည့် Free/Paid quota နှင့် ကုန်ကျစရိတ်သည် ချိတ်ထားသော Gemini API Key ၏ account plan အပေါ် မူတည်ပါတယ်။
      </p>
    </section>
  );
}
