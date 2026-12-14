
import { useMemo, useState } from 'react';

type ScriptScene = {
  id?: string | number;
  originalText?: string;
  translatedText?: string;
  timestamp?: string;
};

type ScriptQualityCheckerProps = {
  initialScript?: string;
  onApply?: (scenes: ScriptScene[]) => void;
};

type Issue = {
  level: 'error' | 'warning' | 'info';
  scene: string;
  message: string;
};

function extractScenes(data: unknown): ScriptScene[] {
  if (Array.isArray(data)) return data as ScriptScene[];

  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;

    if (Array.isArray(record.translations)) {
      return record.translations as ScriptScene[];
    }

    if (Array.isArray(record.scenes)) {
      return record.scenes as ScriptScene[];
    }
  }

  throw new Error(
    'JSON ထဲမှာ Array, translations သို့မဟုတ် scenes မတွေ့ပါ။'
  );
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, '').trim();
}

export default function ScriptQualityChecker({
  initialScript = '',
  onApply,
}: ScriptQualityCheckerProps) {
  const [script, setScript] = useState(initialScript);
  const [scenes, setScenes] = useState<ScriptScene[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');

  const errorCount = issues.filter(
    (item) => item.level === 'error'
  ).length;

  const warningCount = issues.filter(
    (item) => item.level === 'warning'
  ).length;

  const score = useMemo(() => {
    if (!checked || scenes.length === 0) return 0;

    const penalty = errorCount * 15 + warningCount * 5;
    return Math.max(0, Math.min(100, 100 - penalty));
  }, [checked, scenes.length, errorCount, warningCount]);

  function runCheck() {
    setError('');
    setIssues([]);
    setChecked(false);
    setScenes([]);

    try {
      const parsed = JSON.parse(script);
      const list = extractScenes(parsed);
      const results: Issue[] = [];
      const ids = new Set<string>();
      const textMap = new Map<string, number>();

      list.forEach((scene, index) => {
        const sceneName = String(scene.id ?? index + 1);
        const translated = scene.translatedText ?? '';
        const original = scene.originalText ?? '';

        if (scene.id === undefined || scene.id === '') {
          results.push({
            level: 'error',
            scene: sceneName,
            message: 'Scene ID မရှိပါ။',
          });
        } else {
          const id = String(scene.id);

          if (ids.has(id)) {
            results.push({
              level: 'error',
              scene: sceneName,
              message: 'Scene ID ထပ်နေပါတယ်။',
            });
          }

          ids.add(id);
        }

        if (!translated.trim()) {
          results.push({
            level: 'error',
            scene: sceneName,
            message: 'မြန်မာဘာသာပြန်စာသား မရှိပါ။',
          });
          return;
        }

        if (!original.trim()) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: 'မူရင်းစာသား မရှိပါ။',
          });
        }

        const normalized = normalizeText(translated);

        if (textMap.has(normalized)) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: `အခြား Scene ${textMap.get(normalized)} နဲ့ စာသားတူနေပါတယ်။`,
          });
        } else {
          textMap.set(normalized, index + 1);
        }

        if (/[0-9]/.test(translated)) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: 'ASCII နံပါတ် ပါဝင်နေပါတယ်။',
          });
        }

        if (/[A-Za-z]/.test(translated)) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: 'အင်္ဂလိပ်စာလုံး ပါဝင်နေပါတယ်။',
          });
        }

        if (/[一-鿿가-힣]/.test(translated)) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: 'တရုတ် သို့မဟုတ် ကိုရီးယားစာလုံး ပါဝင်နေပါတယ်။',
          });
        }

        if (!/[\u1000-\u109F]/.test(translated)) {
          results.push({
            level: 'warning',
            scene: sceneName,
            message: 'မြန်မာစာလုံး မတွေ့ပါ။',
          });
        }
      });

      if (list.length === 0) {
        results.push({
          level: 'error',
          scene: '-',
          message: 'စစ်ဆေးရန် Scene မရှိပါ။',
        });
      }

      if (results.length === 0) {
        results.push({
          level: 'info',
          scene: '-',
          message: 'အခြေခံစစ်ဆေးမှုအားလုံး အောင်မြင်ပါတယ်။',
        });
      }

      setScenes(list);
      setIssues(results);
      setChecked(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'JSON ဖတ်ရှုရာတွင် အမှားဖြစ်နေပါတယ်။'
      );
    }
  }

  function applyScript() {
    if (!checked || errorCount > 0 || scenes.length === 0) return;
    onApply?.(scenes);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <h2 className="text-xl font-bold">
          Script Quality Checker
        </h2>
        <p className="mt-1 text-sm text-gray-400">
          Movie Recap Script အရည်အသွေးကို အခြေခံစစ်ဆေးပါ။
        </p>
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium">
          Script JSON ထည့်ပါ
        </label>

        <textarea
          value={script}
          onChange={(event) => {
            setScript(event.target.value);
            setChecked(false);
            setError('');
          }}
          rows={10}
          placeholder='{"translations":[{"id":1,"originalText":"...","translatedText":"..."}]}'
          className="w-full rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-sm outline-none focus:border-purple-500"
        />
      </div>

      <button
        type="button"
        onClick={runCheck}
        className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold hover:bg-purple-500"
      >
        စစ်ဆေးမယ်
      </button>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {checked && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-xs text-gray-400">Total Scenes</p>
              <p className="mt-1 text-2xl font-bold">{scenes.length}</p>
            </div>

            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-xs text-gray-400">Quality Score</p>
              <p className="mt-1 text-2xl font-bold">{score}%</p>
            </div>

            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-xs text-gray-400">Errors</p>
              <p className="mt-1 text-2xl font-bold text-red-400">
                {errorCount}
              </p>
            </div>

            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-xs text-gray-400">Warnings</p>
              <p className="mt-1 text-2xl font-bold text-yellow-400">
                {warningCount}
              </p>
            </div>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-purple-500 transition-all"
              style={{ width: `${score}%` }}
            />
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">စစ်ဆေးမှုရလဒ်</h3>

            {issues.map((issue, index) => (
              <div
                key={`${issue.scene}-${index}`}
                className="flex gap-3 rounded-xl border border-white/10 bg-black/20 p-3"
              >
                <span
                  className={
                    issue.level === 'error'
                      ? 'text-red-400'
                      : issue.level === 'warning'
                        ? 'text-yellow-400'
                        : 'text-green-400'
                  }
                >
                  {issue.level === 'error'
                    ? '✕'
                    : issue.level === 'warning'
                      ? '!'
                      : '✓'}
                </span>

                <div>
                  <p className="text-sm font-medium">
                    Scene {issue.scene}
                  </p>
                  <p className="text-sm text-gray-400">
                    {issue.message}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={applyScript}
            disabled={errorCount > 0 || scenes.length === 0}
            className="w-full rounded-xl bg-green-600 px-4 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            စစ်ဆေးပြီးသော Script ကို အသုံးပြုမယ်
          </button>
        </>
      )}

      <p className="text-xs text-gray-500">
        မှတ်ချက် - ဤစစ်ဆေးမှုသည် အခြေခံ JSON နှင့် စာသားပုံစံ
        စစ်ဆေးမှုသာဖြစ်ပြီး အဓိပ္ပာယ်တူညီမှု သို့မဟုတ်
        မြန်မာဘာသာစကားမှန်ကန်မှုကို အပြည့်အဝ အာမမခံပါ။
      </p>
    </section>
  );
}
