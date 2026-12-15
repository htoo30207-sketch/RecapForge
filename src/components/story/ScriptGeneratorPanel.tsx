
import { useState } from 'react';

export const SCRIPT_STYLES = [
  'Storytelling Style',
  'Direct Narration Style',
  'Action Style',
  'Emotional Style',
  'Mystery & Suspense Style',
  'Comedy Style',
  'Epic Fantasy Style',
  'Revenge & Dark Style',
  'Fast-Paced TikTok Style',
  'Movie Recap Style',
  'Story Recap Style',
] as const;

export type ScriptStyle = (typeof SCRIPT_STYLES)[number];

interface ScriptGeneratorPanelProps {
  onGenerate: (data: {
    style: ScriptStyle;
    hookEnabled: boolean;
    hookDuration: number;
    hookScript: string;
    mainStory: string;
  }) => void;
  isGenerating?: boolean;
}

export default function ScriptGeneratorPanel({
  onGenerate,
  isGenerating = false,
}: ScriptGeneratorPanelProps) {
  const [style, setStyle] = useState<ScriptStyle>('Direct Narration Style');
  const [hookEnabled, setHookEnabled] = useState(true);
  const [hookDuration, setHookDuration] = useState(10);
  const [hookScript, setHookScript] = useState('');
  const [mainStory, setMainStory] = useState('');
  const [activeTab, setActiveTab] = useState<'hook' | 'main'>('hook');

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert('Copied successfully!');
    } catch {
      alert('Copy မလုပ်နိုင်ပါ။ စာသားကို ကိုယ်တိုင်ရွေးချယ်ပါ။');
    }
  };

  const handleGenerate = () => {
    onGenerate({
      style,
      hookEnabled,
      hookDuration,
      hookScript,
      mainStory,
    });
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <h2 className="text-lg font-bold text-white">
        AI Script Generator
      </h2>
      <p className="mt-1 text-sm text-gray-400">
        Movie Recap Script ရေးသားရန်
      </p>

      <div className="mt-5">
        <label className="mb-2 block text-sm text-gray-400">
          Script Style
        </label>

        <select
          value={style}
          onChange={(e) => setStyle(e.target.value as ScriptStyle)}
          className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
        >
          {SCRIPT_STYLES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-white">
              Opening Hook
            </h3>
            <p className="mt-1 text-xs text-gray-400">
              Main Story မတိုင်ခင် စိတ်ဝင်စားစေမယ့် အဖွင့်
            </p>
          </div>

          <button
            type="button"
            onClick={() => setHookEnabled(!hookEnabled)}
            className={`rounded-full px-4 py-2 text-xs font-bold ${
              hookEnabled
                ? 'bg-violet-600 text-white'
                : 'bg-white/10 text-gray-400'
            }`}
          >
            {hookEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {hookEnabled && (
          <div className="mt-4">
            <label className="mb-2 block text-xs text-gray-400">
              Hook Duration
            </label>
            <select
              value={hookDuration}
              onChange={(e) => setHookDuration(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white"
            >
              {[5, 8, 10, 12, 15].map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds} Seconds
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('hook')}
          className={`flex-1 rounded-lg p-3 text-sm ${
            activeTab === 'hook'
              ? 'bg-violet-600 text-white'
              : 'bg-white/5 text-gray-400'
          }`}
        >
          Opening Hook
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('main')}
          className={`flex-1 rounded-lg p-3 text-sm ${
            activeTab === 'main'
              ? 'bg-violet-600 text-white'
              : 'bg-white/5 text-gray-400'
          }`}
        >
          Main Story
        </button>
      </div>

      {activeTab === 'hook' && (
        <div className="mt-4">
          <textarea
            value={hookScript}
            onChange={(e) => setHookScript(e.target.value)}
            disabled={!hookEnabled}
            rows={6}
            placeholder="Opening Hook Script..."
            className="w-full rounded-xl border border-white/10 bg-[#09090f] p-4 text-sm text-white outline-none focus:border-violet-500 disabled:opacity-40"
          />

          <button
            type="button"
            disabled={!hookEnabled || !hookScript}
            onClick={() => copyText(hookScript)}
            className="mt-2 rounded-lg bg-white/10 px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            Copy Hook
          </button>
        </div>
      )}

      {activeTab === 'main' && (
        <div className="mt-4">
          <textarea
            value={mainStory}
            onChange={(e) => setMainStory(e.target.value)}
            rows={10}
            placeholder="Main Story Recap Script..."
            className="w-full rounded-xl border border-white/10 bg-[#09090f] p-4 text-sm text-white outline-none focus:border-violet-500"
          />

          <button
            type="button"
            disabled={!mainStory}
            onClick={() => copyText(mainStory)}
            className="mt-2 rounded-lg bg-white/10 px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            Copy Main Story
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={handleGenerate}
        disabled={isGenerating}
        className="mt-5 w-full rounded-xl bg-violet-600 p-4 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
      >
        {isGenerating ? 'Generating...' : 'Generate Recap Script'}
      </button>
    </section>
  );
}
