
import { useEffect, useState } from 'react';

type StorageItem = {
  key: string;
  value: string;
  size: number;
};

export default function StorageManagerPanel() {
  const [items, setItems] = useState<StorageItem[]>([]);
  const [used, setUsed] = useState(0);
  const [message, setMessage] = useState('');

  function refreshStorage() {
    const results: StorageItem[] = [];
    let total = 0;

    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key) continue;

        const value = localStorage.getItem(key) ?? '';
        const size = new Blob([key + value]).size;

        total += size;
        results.push({ key, value, size });
      }

      setItems(results);
      setUsed(total);
    } catch {
      setMessage('Storage ကို ဖတ်ရှု၍မရပါ။');
    }
  }

  useEffect(() => {
    refreshStorage();
  }, []);

  function downloadBackup() {
    try {
      const backup: Record<string, string> = {};

      items.forEach(item => {
        backup[item.key] = item.value;
      });

      const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: 'application/json' }
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'recapforge-backup.json';
      anchor.click();
      URL.revokeObjectURL(url);

      setMessage('Backup ဖိုင်ထုတ်ပြီးပါပြီ။');
    } catch {
      setMessage('Backup ထုတ်၍မရပါ။');
    }
  }

  async function restoreBackup(file: File) {
    try {
      const text = await file.text();
      const data: unknown = JSON.parse(text);

      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid backup format');
      }

      const entries = Object.entries(data as Record<string, unknown>);

      if (
        entries.some(
          ([key, value]) =>
            typeof key !== 'string' ||
            typeof value !== 'string'
        )
      ) {
        throw new Error('Invalid backup data');
      }

      entries.forEach(([key, value]) => {
        localStorage.setItem(key, value as string);
      });

      refreshStorage();
      setMessage('Backup ပြန်ထည့်ပြီးပါပြီ။');
    } catch {
      setMessage('Backup ဖိုင် မှားယွင်းနေပါတယ်။');
    }
  }

  function deleteItem(key: string) {
    const confirmed = window.confirm(
      `"${key}" ကို ဖျက်မှာ သေချာပါသလား။`
    );

    if (!confirmed) return;

    localStorage.removeItem(key);
    refreshStorage();
    setMessage('Storage item ဖျက်ပြီးပါပြီ။');
  }

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(2)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <p className="text-xs uppercase tracking-widest text-purple-400">
          Data Management
        </p>
        <h2 className="mt-1 text-xl font-bold">
          Storage Manager
        </h2>
        <p className="mt-1 text-sm text-gray-400">
          Browser ထဲမှာ သိမ်းထားတဲ့ RecapForge Data များကို စီမံပါ။
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-xs text-gray-400">Storage Items</p>
          <p className="mt-2 text-2xl font-bold">{items.length}</p>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-xs text-gray-400">Estimated Size</p>
          <p className="mt-2 text-2xl font-bold">
            {formatBytes(used)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadBackup}
          className="flex-1 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold hover:bg-purple-500"
        >
          Download Backup
        </button>

        <label className="flex-1 cursor-pointer rounded-xl border border-white/15 px-4 py-3 text-center text-sm font-semibold hover:bg-white/10">
          Restore Backup
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void restoreBackup(file);
              event.target.value = '';
            }}
          />
        </label>

        <button
          type="button"
          onClick={refreshStorage}
          className="rounded-xl border border-white/15 px-4 py-3 text-sm"
        >
          Refresh
        </button>
      </div>

      {message && (
        <p className="rounded-lg bg-white/5 p-3 text-sm text-gray-300">
          {message}
        </p>
      )}

      <div className="space-y-2">
        <h3 className="font-semibold">Stored Data</h3>

        {items.length === 0 ? (
          <p className="rounded-xl bg-white/5 p-4 text-sm text-gray-400">
            သိမ်းထားသော Data မရှိသေးပါ။
          </p>
        ) : (
          items.map(item => (
            <div
              key={item.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3"
            >
              <div className="min-w-0">
                <p className="break-all text-sm font-medium">
                  {item.key}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {formatBytes(item.size)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => deleteItem(item.key)}
                className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-400"
              >
                Delete
              </button>
            </div>
          ))
        )}
      </div>

      <p className="text-xs text-yellow-400">
        သတိပြုရန် - Browser LocalStorage သာ စီမံနိုင်ပါတယ်။
        API Key၊ Password သို့မဟုတ် လျှို့ဝှက်အချက်အလက်များ မသိမ်းပါနှင့်။
        Restore လုပ်ခြင်းသည် အမည်တူ Key များကို အစားထိုးနိုင်ပါတယ်။
      </p>
    </section>
  );
}
