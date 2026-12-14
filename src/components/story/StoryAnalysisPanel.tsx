
import { useState } from 'react';

export interface StoryAnalysis {
  title: string;
  genre: string;
  summary: string;
  mainCharacters: string[];
  keyEvents: string[];
  openingHook: string;
  mainStory: string;
}

interface StoryAnalysisPanelProps {
  analysis: StoryAnalysis;
  onChange: (analysis: StoryAnalysis) => void;
  onAnalyze: () => void;
  isAnalyzing?: boolean;
}

export default function StoryAnalysisPanel({
  analysis,
  onChange,
  onAnalyze,
  isAnalyzing = false,
}: StoryAnalysisPanelProps) {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'characters' | 'events' | 'scripts'
  >('overview');

  const update = (field: keyof StoryAnalysis, value: string) => {
    onChange({ ...analysis, [field]: value });
  };

  const updateList = (
    field: 'mainCharacters' | 'keyEvents',
    index: number,
    value: string
  ) => {
    const updated = [...analysis[field]];
    updated[index] = value;
    onChange({ ...analysis, [field]: updated });
  };

  const addListItem = (field: 'mainCharacters' | 'keyEvents') => {
    onChange({
      ...analysis,
      [field]: [...analysis[field], ''],
    });
  };

  const removeListItem = (
    field: 'mainCharacters' | 'keyEvents',
    index: number
  ) => {
    onChange({
      ...analysis,
      [field]: analysis[field].filter((_, i) => i !== index),
    });
  };

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'characters', label: 'Characters' },
    { id: 'events', label: 'Key Events' },
    { id: 'scripts', label: 'Story Scripts' },
  ] as const;

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            AI Story Analysis
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            ဇာတ်လမ်းအချက်အလက်များ စုစည်းပြင်ဆင်ရန်
          </p>
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing}
          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {isAnalyzing ? 'Analyzing...' : 'Analyze Story'}
        </button>
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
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
        {activeTab === 'overview' && (
          <>
            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Movie Title
              </label>
              <input
                value={analysis.title}
                onChange={(e) => update('title', e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
                placeholder="Enter movie title"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Genre
              </label>
              <input
                value={analysis.genre}
                onChange={(e) => update('genre', e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
                placeholder="Fantasy, Action, Romance..."
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Story Summary
              </label>
              <textarea
                value={analysis.summary}
                onChange={(e) => update('summary', e.target.value)}
                rows={5}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
                placeholder="Movie story summary..."
              />
            </div>
          </>
        )}

        {activeTab === 'characters' && (
          <div className="space-y-3">
            <h3 className="font-semibold text-white">
              Main Characters
            </h3>

            {analysis.mainCharacters.map((character, index) => (
              <div key={index} className="flex gap-2">
                <input
                  value={character}
                  onChange={(e) =>
                    updateList('mainCharacters', index, e.target.value)
                  }
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white"
                  placeholder={`Character ${index + 1}`}
                />
                <button
                  type="button"
                  onClick={() => removeListItem('mainCharacters', index)}
                  className="rounded-lg bg-red-500/10 px-3 text-red-400"
                >
                  Remove
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => addListItem('mainCharacters')}
              className="rounded-lg bg-violet-600/20 px-4 py-2 text-sm text-violet-300"
            >
              + Add Character
            </button>
          </div>
        )}

        {activeTab === 'events' && (
          <div className="space-y-3">
            <h3 className="font-semibold text-white">
              Important Story Events
            </h3>

            {analysis.keyEvents.map((event, index) => (
              <div key={index} className="flex gap-2">
                <textarea
                  value={event}
                  onChange={(e) =>
                    updateList('keyEvents', index, e.target.value)
                  }
                  rows={2}
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white"
                  placeholder={`Story event ${index + 1}`}
                />
                <button
                  type="button"
                  onClick={() => removeListItem('keyEvents', index)}
                  className="rounded-lg bg-red-500/10 px-3 text-red-400"
                >
                  Remove
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => addListItem('keyEvents')}
              className="rounded-lg bg-violet-600/20 px-4 py-2 text-sm text-violet-300"
            >
              + Add Event
            </button>
          </div>
        )}

        {activeTab === 'scripts' && (
          <>
            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Opening Hook
              </label>
              <textarea
                value={analysis.openingHook}
                onChange={(e) => update('openingHook', e.target.value)}
                rows={4}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
                placeholder="Opening hook script..."
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Main Story
              </label>
              <textarea
                value={analysis.mainStory}
                onChange={(e) => update('mainStory', e.target.value)}
                rows={8}
                className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-white outline-none focus:border-violet-500"
                placeholder="Main story recap script..."
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
