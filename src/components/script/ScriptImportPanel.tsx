
import { useMemo, useState } from 'react';

interface ImportedScene {
  id: string | number;
  originalText?: string;
  translatedText?: string;
  startTime?: number;
  endTime?: number;
}

interface ScriptImportPanelProps {
  onImport?: (scenes: ImportedScene[]) => void;
}

export default function ScriptImportPanel({
  onImport,
}: ScriptImportPanelProps) {
  const [jsonText, setJsonText] = useState('');
  const [importedScenes, setImportedScenes] = useState<ImportedScene[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const validation = useMemo(() => {
    if (!jsonText.trim()) {
      return { valid: false, message: 'JSON ထည့်သွင်းရန် လိုအပ်ပါတယ်။' };
    }

    try {
      const parsed = JSON.parse(
        jsonText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
      );

      const scenes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.translations)
          ? parsed.translations
          : Array.isArray(parsed.scenes)
            ? parsed.scenes
            : null;

      if (!scenes) {
        return {
          valid: false,
          message: 'scenes သို့မဟုတ် translations Array မတွေ့ပါ။',
        };
      }

      if (scenes.length === 0) {
        return { valid: false, message: 'Scene များ မပါဝင်ပါ။' };
      }

      const ids = new Set<string>();

      for (const scene of scenes) {
        if (!scene || typeof scene !== 'object') {
          return { valid: false, message: 'Scene တစ်ခု၏ Format မမှန်ပါ။' };
        }

        if (scene.id === undefined || scene.id === null) {
          return { valid: false, message: 'Scene ID မပါဝင်ပါ။' };
        }

        const id = String(scene.id);

        if (ids.has(id)) {
          return { valid: false, message: `Duplicate Scene ID: ${id}` };
        }

        ids.add(id);

        if (
          scene.translatedText !== undefined &&
          typeof scene.translatedText !== 'string'
        ) {
          return {
            valid: false,
            message: `Scene ${id} ၏ translatedText သည် စာသားမဟုတ်ပါ။`,
          };
        }
      }

      return {
        valid: true,
        message: `${scenes.length} Scenes မှန်ကန်ပါတယ်။`,
        scenes: scenes as ImportedScene[],
      };
    } catch {
      return { valid: false, message: 'JSON Syntax မမှန်ပါ။ ပြန်စစ်ပါ။' };
    }
  }, [jsonText]);

  const handleValidate = () => {
    setError('');
    setSuccess('');
    setImportedScenes([]);

    if (!validation.valid || !validation.scenes) {
      setError(validation.message);
      return;
    }

    setImportedScenes(validation.scenes);
    setSuccess(validation.message);
  };

  const handleImport = () => {
    if (importedScenes.length === 0) {
      setError('အရင်ဆုံး Validate လုပ်ပါ။');
      return;
    }

    onImport?.(importedScenes);
    setSuccess(`${importedScenes.length} Scenes ကို Import လုပ်ရန် ပေးပို့ပြီးပါပြီ။`);
    setError('');
  };

  const clearAll = () => {
    setJsonText('');
    setImportedScenes([]);
    setError('');
    setSuccess('');
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <h2 className="text-xl font-bold">ChatGPT Script Import</h2>
        <p className="mt-1 text-sm text-gray-400">
          ChatGPT JSON ဇာတ်ညွှန်းကို ထည့်သွင်းပြီး စစ်ဆေးပါ။
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between gap-2">
          <label className="text-sm font-semibold">JSON Script</label>
          <span className="text-xs text-gray-400">
            {jsonText.length.toLocaleString()} characters
          </span>
        </div>

        <textarea
          value={jsonText}
          onChange={(event) => {
            setJsonText(event.target.value);
            setImportedScenes([]);
            setError('');
            setSuccess('');
          }}
          placeholder={'{\n  "translations": [\n    {\n      "id": 1,\n      "translatedText": "မြန်မာဇာတ်ညွှန်း"\n    }\n  ]\n}'}
          rows={12}
          className="w-full rounded-xl border border-white/10 bg-black/30 p-4 font-mono text-sm text-white outline-none focus:border-purple-500"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleValidate}
          className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold hover:bg-purple-500"
        >
          JSON Validate
        </button>

        <button
          type="button"
          onClick={clearAll}
          className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300 hover:bg-white/5"
        >
          Clear
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-300">
          {success}
        </div>
      )}

      {importedScenes.length > 0 && (
        <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Import Preview</h3>
            <span className="text-xs text-purple-300">
              {importedScenes.length} Scenes
            </span>
          </div>

          <div className="max-h-80 space-y-3 overflow-y-auto">
            {importedScenes.map((scene, index) => (
              <div
                key={`${scene.id}-${index}`}
                className="rounded-lg border border-white/10 bg-black/20 p-3"
              >
                <p className="mb-2 text-xs font-bold text-purple-300">
                  Scene ID: {scene.id}
                </p>

                {scene.originalText && (
                  <p className="mb-2 text-xs text-gray-400">
                    Original: {scene.originalText}
                  </p>
                )}

                <p className="text-sm leading-6 text-gray-200">
                  {scene.translatedText || 'ဘာသာပြန်စာသား မပါဝင်ပါ။'}
                </p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleImport}
            className="w-full rounded-xl bg-green-600 px-5 py-3 text-sm font-bold hover:bg-green-500"
          >
            Import {importedScenes.length} Scenes
          </button>
        </div>
      )}

      <p className="text-xs leading-5 text-gray-500">
        သတိပြုရန်။ လက်ရှိ Validator သည် JSON ဖွဲ့စည်းပုံ၊ Scene ID ထပ်နေမှုနှင့်
        translatedText အမျိုးအစားကို စစ်ဆေးပေးပါတယ်။ မူရင်း Scene အရေအတွက်၊
        Timestamp၊ Chunk အစဉ်လိုက်နှင့် Hook/Main Story ကိုက်ညီမှုတို့ကို
        အပြည့်အစုံစစ်ဆေးရန် နောက်ထပ် Validation Logic လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
