
import { useState } from 'react';

export type AIProviderConfig = {
  provider: 'gemini' | 'openai' | 'custom';
  model: string;
  apiKey: string;
  endpoint: string;
  temperature: number;
  maxOutputTokens: number;
};

type Props = {
  initialConfig?: Partial<AIProviderConfig>;
  onSave?: (config: AIProviderConfig) => void;
};

const defaultConfig: AIProviderConfig = {
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  apiKey: '',
  endpoint: '',
  temperature: 0.7,
  maxOutputTokens: 8192,
};

export default function AIProviderSettings({
  initialConfig = {},
  onSave,
}: Props) {
  const [config, setConfig] = useState<AIProviderConfig>({
    ...defaultConfig,
    ...initialConfig,
  });

  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof AIProviderConfig>(
    key: K,
    value: AIProviderConfig[K]
  ) {
    setConfig(previous => ({
      ...previous,
      [key]: value,
    }));
    setSaved(false);
  }

  function save() {
    onSave?.(config);
    setSaved(true);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <p className="text-xs uppercase tracking-widest text-purple-400">
          Artificial Intelligence
        </p>
        <h2 className="mt-1 text-xl font-bold">
          AI Provider Settings
        </h2>
        <p className="mt-1 text-sm text-gray-400">
          AI Script Generation နဲ့ Story Analysis အတွက် Provider သတ်မှတ်ပါ။
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">AI Provider</label>
        <select
          value={config.provider}
          onChange={e => update(
            'provider',
            e.target.value as AIProviderConfig['provider']
          )}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          <option value="gemini">Google Gemini</option>
          <option value="openai">OpenAI</option>
          <option value="custom">Custom API</option>
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Model Name</label>
        <input
          value={config.model}
          onChange={e => update('model', e.target.value)}
          placeholder="gemini-2.5-flash"
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white outline-none focus:border-purple-500"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">API Key</label>
        <div className="flex gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            value={config.apiKey}
            onChange={e => update('apiKey', e.target.value)}
            placeholder="Enter your API key"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#20202d] p-3 text-white outline-none focus:border-purple-500"
          />
          <button
            type="button"
            onClick={() => setShowKey(!showKey)}
            className="rounded-xl border border-white/10 px-3 text-sm"
          >
            {showKey ? 'Hide' : 'Show'}
          </button>
        </div>
        <p className="text-xs text-yellow-400">
          လုံခြုံရေးသတိပြုရန် - API Key ကို Frontend ထဲမှာ တိုက်ရိုက်
          မသိမ်းပါနှင့်။ Backend Environment Variable မှတစ်ဆင့်သာ အသုံးပြုပါ။
        </p>
      </div>

      {config.provider === 'custom' && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Custom API Endpoint</label>
          <input
            value={config.endpoint}
            onChange={e => update('endpoint', e.target.value)}
            placeholder="https://your-api.example.com"
            className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white outline-none focus:border-purple-500"
          />
        </div>
      )}

      <div className="space-y-2">
        <div className="flex justify-between">
          <label className="text-sm">Temperature</label>
          <span className="text-sm text-purple-400">
            {config.temperature.toFixed(1)}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={config.temperature}
          onChange={e => update('temperature', Number(e.target.value))}
          className="w-full accent-purple-500"
        />
        <p className="text-xs text-gray-500">
          နည်းလျှင် တည်ငြိမ်သောအဖြေ၊ များလျှင် ဖန်တီးမှု ပိုများနိုင်သည်။
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Maximum Output Tokens</label>
        <select
          value={config.maxOutputTokens}
          onChange={e => update('maxOutputTokens', Number(e.target.value))}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          <option value={2048}>2,048</option>
          <option value={4096}>4,096</option>
          <option value={8192}>8,192</option>
          <option value={16384}>16,384</option>
          <option value={32768}>32,768</option>
        </select>
      </div>

      <button
        type="button"
        onClick={save}
        className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold hover:bg-purple-500"
      >
        Save AI Configuration
      </button>

      {saved && (
        <p className="text-sm text-green-400">
          Configuration ကို Parent Component ဆီ ပို့ပြီးပါပြီ။
        </p>
      )}

      <p className="text-xs text-gray-500">
        ဒီ Panel သည် Settings UI သာဖြစ်သည်။ AI API ချိတ်ဆက်မှု၊ Key
        လုံခြုံစွာသိမ်းဆည်းမှုနှင့် Model စမ်းသပ်မှုတို့အတွက် Backend
        လိုအပ်သည်။
      </p>
    </section>
  );
}
