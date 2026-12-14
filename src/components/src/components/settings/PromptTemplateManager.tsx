
import { useState } from 'react';

type PromptTemplate = {
  id: string;
  name: string;
  category: string;
  content: string;
};

const starterTemplates: PromptTemplate[] = [
  {
    id: 'story-analysis',
    name: 'Story Analysis',
    category: 'Analysis',
    content: 'Analyze the movie story, characters, key events, and conflicts. Do not invent events that are not supported by the source.',
  },
  {
    id: 'recap-script',
    name: 'Movie Recap Script',
    category: 'Script',
    content: 'Create a clear, engaging movie recap script. Keep the opening hook separate from the main story. Preserve the original scene order.',
  },
  {
    id: 'myanmar-translation',
    name: 'Myanmar Translation',
    category: 'Translation',
    content: 'Translate into natural spoken Myanmar Burmese. Preserve every scene ID, order, timestamp, and originalText. Do not invent plot details.',
  },
  {
    id: 'quality-review',
    name: 'Script Quality Review',
    category: 'Quality',
    content: 'Check missing scene IDs, repeated text, missing translations, and formatting problems. Report uncertain cases instead of guessing.',
  },
];

type Props = {
  onUseTemplate?: (template: PromptTemplate) => void;
};

export default function PromptTemplateManager({
  onUseTemplate,
}: Props) {
  const [templates, setTemplates] = useState(starterTemplates);
  const [selectedId, setSelectedId] = useState(starterTemplates[0].id);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Script');
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const selected = templates.find(item => item.id === selectedId);

  const filtered = templates.filter(item =>
    `${item.name} ${item.category}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function resetForm() {
    setName('');
    setCategory('Script');
    setContent('');
    setEditingId(null);
  }

  function editTemplate(template: PromptTemplate) {
    setSelectedId(template.id);
    setEditingId(template.id);
    setName(template.name);
    setCategory(template.category);
    setContent(template.content);
  }

  function saveTemplate() {
    if (!name.trim() || !content.trim()) return;

    if (editingId) {
      setTemplates(previous =>
        previous.map(item =>
          item.id === editingId
            ? { ...item, name: name.trim(), category, content }
            : item
        )
      );
      setSelectedId(editingId);
    } else {
      const newTemplate: PromptTemplate = {
        id: crypto.randomUUID(),
        name: name.trim(),
        category,
        content,
      };

      setTemplates(previous => [...previous, newTemplate]);
      setSelectedId(newTemplate.id);
    }

    resetForm();
  }

  function deleteTemplate(id: string) {
    setTemplates(previous => previous.filter(item => item.id !== id));

    if (selectedId === id) {
      const next = templates.find(item => item.id !== id);
      setSelectedId(next?.id ?? '');
    }

    if (editingId === id) resetForm();
  }

  function exportTemplates() {
    const blob = new Blob(
      [JSON.stringify(templates, null, 2)],
      { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'recapforge-prompt-templates.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-purple-400">
            AI Workspace
          </p>
          <h2 className="mt-1 text-xl font-bold">
            Prompt Template Manager
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            AI Prompt များကို စီမံပြီး ပြန်အသုံးပြုပါ။
          </p>
        </div>

        <button
          type="button"
          onClick={exportTemplates}
          className="rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/10"
        >
          Export JSON
        </button>
      </div>

      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search templates..."
        className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white outline-none"
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Templates</h3>

          {filtered.length === 0 && (
            <p className="rounded-xl bg-white/5 p-4 text-sm text-gray-400">
              Template မတွေ့ပါ။
            </p>
          )}

          {filtered.map(template => (
            <div
              key={template.id}
              className={`rounded-xl border p-3 ${
                selectedId === template.id
                  ? 'border-purple-500 bg-purple-500/10'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedId(template.id)}
                className="w-full text-left"
              >
                <p className="font-medium">{template.name}</p>
                <p className="mt-1 text-xs text-gray-400">
                  {template.category}
                </p>
              </button>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => editTemplate(template)}
                  className="rounded-lg border border-white/10 px-3 py-1 text-xs"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteTemplate(template.id)}
                  className="rounded-lg border border-red-500/30 px-3 py-1 text-xs text-red-400"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Template Preview</h3>

          {selected ? (
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="font-semibold">{selected.name}</p>
              <p className="mt-1 text-xs text-purple-400">
                {selected.category}
              </p>
              <pre className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-300">
                {selected.content}
              </pre>
              <button
                type="button"
                onClick={() => onUseTemplate?.(selected)}
                className="mt-4 w-full rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold hover:bg-purple-500"
              >
                Use This Template
              </button>
            </div>
          ) : (
            <p className="rounded-xl bg-white/5 p-4 text-sm text-gray-400">
              Template တစ်ခုရွေးပါ။
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-white/10 p-4">
        <h3 className="font-semibold">
          {editingId ? 'Edit Template' : 'Create New Template'}
        </h3>

        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Template name"
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        />

        <select
          value={category}
          onChange={e => setCategory(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 text-white"
        >
          <option value="Analysis">Analysis</option>
          <option value="Script">Script</option>
          <option value="Translation">Translation</option>
          <option value="Quality">Quality</option>
          <option value="Other">Other</option>
        </select>

        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          rows={7}
          placeholder="Write your AI prompt here..."
          className="w-full rounded-xl border border-white/10 bg-[#20202d] p-3 font-mono text-sm text-white"
        />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={saveTemplate}
            disabled={!name.trim() || !content.trim()}
            className="flex-1 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold disabled:opacity-40"
          >
            {editingId ? 'Update Template' : 'Save Template'}
          </button>

          <button
            type="button"
            onClick={resetForm}
            className="rounded-xl border border-white/15 px-4 py-3 text-sm"
          >
            Clear
          </button>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        လက်ရှိ Template များသည် Component အတွင်း ယာယီသိမ်းထားခြင်းဖြစ်သည်။
        အမြဲတမ်းသိမ်းဆည်းရန် LocalStorage သို့မဟုတ် Backend ချိတ်ဆက်ရန် လိုအပ်သည်။
      </p>
    </section>
  );
}
