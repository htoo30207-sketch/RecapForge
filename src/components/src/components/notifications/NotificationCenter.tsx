
import { useMemo, useState } from 'react';

type NotificationType = 'success' | 'warning' | 'error' | 'info';

export type RecapNotification = {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  createdAt: string;
  read: boolean;
};

type Props = {
  initialNotifications?: RecapNotification[];
  onNotificationsChange?: (items: RecapNotification[]) => void;
};

export default function NotificationCenter({
  initialNotifications = [],
  onNotificationsChange,
}: Props) {
  const [notifications, setNotifications] = useState(
    initialNotifications
  );
  const [filter, setFilter] = useState('all');

  const unreadCount = useMemo(
    () => notifications.filter(item => !item.read).length,
    [notifications]
  );

  const filtered = notifications.filter(item => {
    if (filter === 'unread') return !item.read;
    if (filter === 'read') return item.read;
    return true;
  });

  function update(items: RecapNotification[]) {
    setNotifications(items);
    onNotificationsChange?.(items);
  }

  function markRead(id: string) {
    update(
      notifications.map(item =>
        item.id === id ? { ...item, read: true } : item
      )
    );
  }

  function markAllRead() {
    update(notifications.map(item => ({ ...item, read: true })));
  }

  function removeNotification(id: string) {
    update(notifications.filter(item => item.id !== id));
  }

  function clearAll() {
    if (!window.confirm('Notification အားလုံးကို ဖျက်မှာ သေချာပါသလား။')) {
      return;
    }
    update([]);
  }

  function addDemoNotification(type: NotificationType) {
    const titles: Record<NotificationType, string> = {
      success: 'Project Completed',
      warning: 'Review Required',
      error: 'Processing Failed',
      info: 'New Recap Update',
    };

    const messages: Record<NotificationType, string> = {
      success: 'Recap Project ပြီးစီးသွားပါပြီ။',
      warning: 'Script Quality Checker မှာ ပြန်စစ်ရန် အချက်ရှိပါတယ်။',
      error: 'Processing မအောင်မြင်ပါ။ ပြန်လည်စမ်းသပ်ပါ။',
      info: 'RecapForge မှာ Update အသစ်ရှိပါတယ်။',
    };

    const item: RecapNotification = {
      id: crypto.randomUUID(),
      title: titles[type],
      message: messages[type],
      type,
      createdAt: new Date().toISOString(),
      read: false,
    };

    update([item, ...notifications]);
  }

  const icon: Record<NotificationType, string> = {
    success: '✓',
    warning: '!',
    error: '✕',
    info: 'i',
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-purple-400">
            Activity Center
          </p>
          <h2 className="mt-1 text-xl font-bold">
            Notifications
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            အသိပေးချက်များကို စီမံပါ။
          </p>
        </div>

        <span className="rounded-xl bg-purple-500/15 px-3 py-2 text-sm text-purple-300">
          {unreadCount} Unread
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ['all', 'All'],
          ['unread', 'Unread'],
          ['read', 'Read'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-lg px-4 py-2 text-sm ${
              filter === value
                ? 'bg-purple-600 text-white'
                : 'border border-white/10 text-gray-400'
            }`}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={markAllRead}
          className="ml-auto rounded-lg border border-white/10 px-3 py-2 text-xs"
        >
          Mark All Read
        </button>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 py-10 text-center text-sm text-gray-500">
            Notification မရှိသေးပါ။
          </div>
        ) : (
          filtered.map(item => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 ${
                item.read
                  ? 'border-white/10 bg-white/[0.02]'
                  : 'border-purple-500/30 bg-purple-500/[0.06]'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold ${
                  item.type === 'success'
                    ? 'bg-green-500/15 text-green-400'
                    : item.type === 'warning'
                      ? 'bg-yellow-500/15 text-yellow-400'
                      : item.type === 'error'
                        ? 'bg-red-500/15 text-red-400'
                        : 'bg-blue-500/15 text-blue-400'
                }`}>
                  {icon[item.type]}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-semibold">{item.title}</p>
                    {!item.read && (
                      <span className="text-xs text-purple-400">
                        New
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-sm text-gray-400">
                    {item.message}
                  </p>

                  <p className="mt-2 text-xs text-gray-500">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>

                  <div className="mt-3 flex gap-2">
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        className="text-xs text-purple-400"
                      >
                        Mark Read
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeNotification(item.id)}
                      className="text-xs text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-white/10 p-4">
        <h3 className="text-sm font-semibold">
          Test Notifications
        </h3>

        <div className="grid grid-cols-2 gap-2">
          {(['success', 'warning', 'error', 'info'] as const).map(type => (
            <button
              key={type}
              type="button"
              onClick={() => addDemoNotification(type)}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs capitalize hover:bg-white/10"
            >
              + {type}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={clearAll}
          disabled={notifications.length === 0}
          className="w-full rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-400 disabled:opacity-40"
        >
          Clear All Notifications
        </button>
      </div>

      <p className="text-xs text-gray-500">
        လက်ရှိ Notification များသည် Component အတွင်း ယာယီသာရှိသည်။
        အမှန်တကယ် AI၊ Export နှင့် Project Event များမှ အသိပေးချက်ရရန်
        Backend နှင့် ချိတ်ဆက်ရန် လိုအပ်သည်။
      </p>
    </section>
  );
}
