
import { useLayoutEffect, useRef, useState } from 'react';

export interface SubtitleItem {
  id: number;
  startTime: number;
  endTime: number;
  text: string;
}

interface SubtitleEditorPanelProps {
  subtitles: SubtitleItem[];
  onChange: (subtitles: SubtitleItem[]) => void;
}

export default function SubtitleEditorPanel({
  subtitles,
  onChange,
}: SubtitleEditorPanelProps) {
  const [fontSize, setFontSize] = useState(42);
  const [fontColor, setFontColor] = useState('#ffffff');
  const [activeId, setActiveId] = useState<number | null>(null);
  const [fittedFontSize, setFittedFontSize] = useState(fontSize);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const previewTextRef = useRef<HTMLParagraphElement | null>(null);
  const activeText =
    subtitles.find((item) => item.id === activeId)?.text || 'Subtitle Preview';


  useLayoutEffect(() => {
    const box = previewBoxRef.current;
    const text = previewTextRef.current;
    if (!box || !text) return;

    const fitText = () => {
      const maxHeight = Math.max(24, box.clientHeight - 24);
      const maxWidth = Math.max(24, box.clientWidth - 24);
      let nextSize = fontSize;
      text.style.fontSize = String(nextSize) + 'px';

      while (
        nextSize > 10 &&
        (text.scrollHeight > maxHeight || text.scrollWidth > maxWidth)
      ) {
        nextSize -= 1;
        text.style.fontSize = String(nextSize) + 'px';
      }

      setFittedFontSize((current) =>
        current === nextSize ? current : nextSize
      );
    };

    fitText();
    const observer = new ResizeObserver(fitText);
    observer.observe(box);
    return () => observer.disconnect();
  }, [fontSize, activeText]);

  const updateSubtitle = (
    id: number,
    field: keyof SubtitleItem,
    value: string | number
  ) => {
    onChange(
      subtitles.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  const addSubtitle = () => {
    const last = subtitles[subtitles.length - 1];
    const start = last ? last.endTime : 0;

    onChange([
      ...subtitles,
      {
        id: Date.now(),
        startTime: start,
        endTime: start + 3,
        text: '',
      },
    ]);
  };

  const deleteSubtitle = (id: number) => {
    onChange(subtitles.filter((item) => item.id !== id));
  };

  const formatSrtTime = (seconds: number) => {
    const ms = Math.round(seconds * 1000);
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const millis = ms % 1000;

    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
  };

  const exportSrt = () => {
    const content = subtitles
      .map((item, index) =>
        `${index + 1}\n${formatSrtTime(item.startTime)} --> ${formatSrtTime(item.endTime)}\n${item.text}\n`
      )
      .join('\n');

    const blob = new Blob([content], {
      type: 'text/plain;charset=utf-8',
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'recap-subtitles.srt';
    link.click();

    URL.revokeObjectURL(url);
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            Subtitle Editor
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Subtitle စာသားနှင့် Timing ပြင်ဆင်ရန်
          </p>
        </div>

        <button
          type="button"
          onClick={exportSrt}
          disabled={subtitles.length === 0}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          Export SRT
        </button>
      </div>

      <div ref={previewBoxRef} className="mt-5 flex aspect-video min-h-48 w-full items-center justify-center overflow-hidden rounded-xl bg-black p-3">
        <p
          ref={previewTextRef}
          style={{
            color: fontColor,
            fontSize: `${fittedFontSize}px`,
            maxWidth: '100%',
            maxHeight: '100%',
            overflow: 'hidden',
            overflowWrap: 'anywhere',
            boxSizing: 'border-box',
            textShadow: '2px 2px 4px black',
          }}
          className="w-full text-center font-bold leading-snug"
        >
          {activeText}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-xs text-gray-400">
            Font Size: {fontSize}px
          </label>
          <input
            type="range"
            min="18"
            max="72"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs text-gray-400">
            Font Color
          </label>
          <input
            type="color"
            value={fontColor}
            onChange={(e) => setFontColor(e.target.value)}
            className="h-9 w-full cursor-pointer rounded bg-transparent"
          />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h3 className="font-semibold text-white">
          Subtitle Tracks ({subtitles.length})
        </h3>

        <button
          type="button"
          onClick={addSubtitle}
          className="rounded-lg bg-violet-600/20 px-3 py-2 text-sm text-violet-300"
        >
          + Add Subtitle
        </button>
      </div>

      <div className="mt-3 space-y-3">
        {subtitles.map((item) => (
          <article
            key={item.id}
            onClick={() => setActiveId(item.id)}
            className={`rounded-xl border p-4 ${
              activeId === item.id
                ? 'border-violet-500 bg-violet-500/5'
                : 'border-white/10 bg-white/[0.03]'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                Subtitle #{item.id}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteSubtitle(item.id);
                  if (activeId === item.id) setActiveId(null);
                }}
                className="text-xs text-red-400"
              >
                Delete
              </button>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-3">
              <label className="text-xs text-gray-400">
                Start (seconds)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.startTime}
                  onChange={(e) =>
                    updateSubtitle(item.id, 'startTime', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#09090f] p-2 text-sm text-white"
                />
              </label>

              <label className="text-xs text-gray-400">
                End (seconds)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.endTime}
                  onChange={(e) =>
                    updateSubtitle(item.id, 'endTime', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#09090f] p-2 text-sm text-white"
                />
              </label>
            </div>

            <textarea
              value={item.text}
              onChange={(e) =>
                updateSubtitle(item.id, 'text', e.target.value)
              }
              rows={2}
              placeholder="မြန်မာ Subtitle စာသား..."
              className="w-full rounded-lg border border-white/10 bg-[#09090f] p-3 text-sm text-white"
            />
          </article>
        ))}
      </div>
    </section>
  );
}
