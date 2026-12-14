
import { useState } from 'react';

export interface TranslationScene {
  id: number;
  originalText: string;
  translatedText: string;
  startTime?: number;
  endTime?: number;
  status: 'pending' | 'translated' | 'uncertain';
}

interface TranslationPanelProps {
  scenes: TranslationScene[];
  onScenesChange: (scenes: TranslationScene[]) => void;
  onTranslate: () => void;
  isTranslating?: boolean;
}

export default function TranslationPanel({
  scenes,
  onScenesChange,
  onTranslate,
  isTranslating = false,
}: TranslationPanelProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'translated'>('all');

  const updateTranslation = (id: number, translatedText: string) => {
    onScenesChange(
      scenes.map((scene) =>
        scene.id === id
          ? {
              ...scene,
              translatedText,
              status: translatedText.trim() ? 'translated' : 'pending',
            }
          : scene
      )
    );
  };

  const filteredScenes = scenes.filter((scene) => {
    if (activeTab === 'pending') return scene.status === 'pending';
    if (activeTab === 'translated') return scene.status === 'translated';
    return true;
  });

  const translatedCount = scenes.filter(
    (scene) => scene.status === 'translated'
  ).length;

  const copyAll = async () => {
    const text = scenes
      .filter((scene) => scene.translatedText.trim())
      .map((scene) => `${scene.id}. ${scene.translatedText}`)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      alert('Translations copied!');
    } catch {
      alert('Copy မလုပ်နိုင်ပါ။');
    }
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            Myanmar Translation
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Scene တစ်ခုချင်းစီ မြန်မာဘာသာပြန်ရန်
          </p>
        </div>

        <button
          type="button"
          onClick={onTranslate}
          disabled={isTranslating || scenes.length === 0}
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {isTranslating ? 'Translating...' : 'Translate All'}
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
          <p className="text-xs text-gray-400">Translated</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">
            {translatedCount}
          </p>
        </div>
      </div>

      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-violet-500 transition-all"
          style={{
            width: scenes.length
              ? `${(translatedCount / scenes.length) * 100}%`
              : '0%',
          }}
        />
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto">
        {[
          { id: 'all', label: 'All Scenes' },
          { id: 'pending', label: 'Pending' },
          { id: 'translated', label: 'Translated' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm ${
              activeTab === tab.id
                ? 'bg-violet-600 text-white'
                : 'bg-white/5 text-gray-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-4">
        {filteredScenes.length === 0 ? (
          <p className="rounded-xl bg-white/5 p-6 text-center text-sm text-gray-400">
            ပြသရန် Scene မရှိသေးပါ။
          </p>
        ) : (
          filteredScenes.map((scene) => (
            <article
              key={scene.id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  Scene {scene.id}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs ${
                    scene.status === 'translated'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : scene.status === 'uncertain'
                        ? 'bg-amber-500/10 text-amber-400'
                        : 'bg-white/10 text-gray-400'
                  }`}
                >
                  {scene.status}
                </span>
              </div>

              <label className="mb-2 block text-xs text-gray-400">
                Original Text
              </label>

              <textarea
                value={scene.originalText}
                readOnly
                rows={3}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-gray-300"
              />

              <label className="mb-2 mt-4 block text-xs text-gray-400">
                Myanmar Translation
              </label>

              <textarea
                value={scene.translatedText}
                onChange={(event) =>
                  updateTranslation(scene.id, event.target.value)
                }
                rows={4}
                placeholder="မြန်မာဘာသာပြန်စာသား..."
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white outline-none focus:border-violet-500"
              />
            </article>
          ))
        )}
      </div>

      <button
        type="button"
        onClick={copyAll}
        disabled={translatedCount === 0}
        className="mt-5 w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm font-semibold text-white disabled:opacity-40"
      >
        Copy All Translations
      </button>
    </section>
  );
}
