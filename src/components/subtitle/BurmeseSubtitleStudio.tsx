
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

type SubtitlePosition = 'top' | 'center' | 'bottom';

interface BurmeseSubtitleStudioProps {
  onSubtitlesChange?: (subtitles: SubtitleCue[]) => void;
  onAppearanceChange?: (appearance: {
    fontSize: number;
    fontColor: string;
    background: boolean;
    position: SubtitlePosition;
    outline: boolean;
  }) => void;
  initialSubtitles?: SubtitleCue[];
  videoSrc?: string;
}

const createCue = (number: number): SubtitleCue => ({
  id: crypto.randomUUID(),
  start: number * 5,
  end: number * 5 + 4,
  text: '',
});

const formatSrtTime = (seconds: number) => {
  const milliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(milliseconds / 3600000);
  const minutes = Math.floor((milliseconds % 3600000) / 60000);
  const secs = Math.floor((milliseconds % 60000) / 1000);
  const ms = milliseconds % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
};

export default function BurmeseSubtitleStudio({
  onSubtitlesChange,
  onAppearanceChange,
  initialSubtitles = [],
  videoSrc,
}: BurmeseSubtitleStudioProps) {
  // Do not create a blank cue automatically: imported subtitles should be the
  // only cues shown until the user explicitly taps Add Subtitle.
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>(initialSubtitles);
  const [selectedId, setSelectedId] = useState(initialSubtitles[0]?.id ?? '');
  const [fontSize, setFontSize] = useState(32);
  const [fontColor, setFontColor] = useState('#ffffff');
  const [background, setBackground] = useState(true);
  const [position, setPosition] = useState<SubtitlePosition>('bottom');
  const [outline, setOutline] = useState(true);
  const [previewText, setPreviewText] = useState(true);
  const [previewTime, setPreviewTime] = useState(0);
  const [fittedFontSize, setFittedFontSize] = useState(fontSize);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const previewTextRef = useRef<HTMLSpanElement | null>(null);

  const selected = subtitles.find((item) => item.id === selectedId);
  const activePreviewCue = subtitles.find((item) =>
    item.text.trim() && previewTime >= item.start && previewTime <= item.end
  ) || (selected?.text.trim() ? selected : undefined);

  useEffect(() => {
    onAppearanceChange?.({ fontSize, fontColor, background, position, outline });
  }, [onAppearanceChange, fontSize, fontColor, background, position, outline]);

  useEffect(() => {
    if (!initialSubtitles.length) return;
    const existingIds = new Set(subtitles.map((cue) => cue.id));
    const additions = initialSubtitles.filter((cue) => !existingIds.has(cue.id));
    if (!additions.length) return;
    const merged = [...subtitles, ...additions].sort((a, b) => a.start - b.start);
    setSubtitles(merged);
    setSelectedId((currentId) => {
      const currentCue = subtitles.find((cue) => cue.id === currentId);
      return currentCue ? currentId : additions[0].id;
    });
    onSubtitlesChange?.(merged);
  }, [initialSubtitles, onSubtitlesChange, subtitles]);

  useLayoutEffect(() => {
    const box = previewBoxRef.current;
    const text = previewTextRef.current;
    if (!box || !text) return;

    const fitText = () => {
      const availableHeight = Math.max(24, box.clientHeight - 24);
      const availableWidth = Math.max(24, box.clientWidth - 24);
      let nextSize = fontSize;

      text.style.fontSize = String(nextSize) + 'px';
      while (
        nextSize > 10 &&
        (text.scrollHeight > availableHeight ||
          text.scrollWidth > availableWidth)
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
  }, [fontSize, selected?.text, position, previewText]);



  const updateSubtitles = (updated: SubtitleCue[]) => {
    setSubtitles(updated);
    onSubtitlesChange?.(updated);
  };

  const updateCue = (
    id: string,
    field: keyof SubtitleCue,
    value: string | number
  ) => {
    updateSubtitles(
      subtitles.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  const addCue = () => {
    const last = subtitles[subtitles.length - 1];
    const next = createCue(subtitles.length);

    if (last) {
      next.start = last.end;
      next.end = last.end + 4;
    }

    updateSubtitles([...subtitles, next]);
    setSelectedId(next.id);
  };

  const removeCue = (id: string) => {
    const updated = subtitles.filter((item) => item.id !== id);
    updateSubtitles(updated);

    if (selectedId === id) {
      setSelectedId(updated[0]?.id ?? '');
    }
  };

  const srtContent = useMemo(
    () =>
      subtitles
        .filter((item) => item.text.trim() && Number.isFinite(item.start) && Number.isFinite(item.end) && item.start >= 0 && item.end > item.start)
        .map(
          (item, index) =>
            `${index + 1}\n${formatSrtTime(item.start)} --> ${formatSrtTime(item.end)}\n${item.text.trim()}`
        )
        .join('\n\n'),
    [subtitles]
  );

  const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
  };

  const subtitleStyle = {
    fontSize: `${fittedFontSize}px`,
    color: fontColor,
    backgroundColor: background ? 'rgba(0,0,0,0.72)' : 'transparent',
    textShadow: outline
      ? '2px 2px 3px #000, -2px -2px 3px #000'
      : 'none',
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Burmese Subtitle Studio</h2>
          <p className="mt-1 text-sm text-gray-400">
            မြန်မာစာတန်းထိုးများကို ပြင်ဆင်စီမံပါ။
          </p>
        </div>

        <span className="rounded-full bg-purple-500/15 px-3 py-1 text-xs text-purple-300">
          {subtitles.length} Cues
        </span>
      </div>

      <div
        ref={previewBoxRef}
        className="relative flex min-h-48 aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-black"
      >
        {videoSrc ? (
          <video
            src={videoSrc}
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={(event) => setPreviewTime(event.currentTarget.currentTime)}
            onSeeked={(event) => setPreviewTime(event.currentTarget.currentTime)}
            className="absolute inset-0 h-full w-full bg-black object-contain"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 border border-dashed border-white/20 px-4 text-center text-sm text-gray-400">
            <span className="text-2xl">▶</span>
            <strong className="text-white">Video Preview မရသေးပါ</strong>
            <span>My Projects ထဲမှာ Video ကို Import လုပ်ပါ။ ဒီနေရာမှာ မူရင်း Video ပေါ် Subtitle ကို တိုက်ရိုက်မြင်ရပါမယ်။</span>
          </div>
        )}
        {videoSrc && previewText && (
          <div
            className={`pointer-events-none absolute inset-x-3 top-3 bottom-3 z-10 flex justify-center overflow-hidden text-center ${
              position === 'top' ? 'items-start' : position === 'center' ? 'items-center' : 'items-end'
            }`}
          >
            <span
              ref={previewTextRef}
              style={{ ...subtitleStyle, fontSize: `${fittedFontSize}px`, maxWidth: '100%', maxHeight: '100%', overflow: 'hidden', overflowWrap: 'anywhere', boxSizing: 'border-box' }}
              className="block w-full rounded px-3 py-2 leading-snug"
            >
              {activePreviewCue?.text || ''}
            </span>
          </div>
        )}
        <span className="pointer-events-none absolute bottom-2 right-2 z-20 rounded bg-black/60 px-2 py-1 text-[10px] text-gray-300">
          {videoSrc ? `Preview ${previewTime.toFixed(1)}s` : 'No video loaded'}
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Subtitle Timeline</h3>
          <button
            type="button"
            onClick={addCue}
            className="rounded-lg bg-purple-600 px-3 py-2 text-sm"
          >
            + Add Subtitle
          </button>
        </div>

        {subtitles.map((item, index) => (
          <div
            key={item.id}
            className={`rounded-xl border p-3 ${
              selectedId === item.id
                ? 'border-purple-500 bg-purple-500/10'
                : 'border-white/10 bg-white/5'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="text-sm font-semibold"
              >
                Subtitle {index + 1}
              </button>

              <button
                type="button"
                onClick={() => removeCue(item.id)}
                className="text-xs text-red-300"
              >
                Delete
              </button>
            </div>

            <p className="text-xs text-gray-400">
              {formatSrtTime(item.start)} → {formatSrtTime(item.end)}
            </p>

            <p className="mt-2 line-clamp-2 text-sm">
              {item.text || 'စာသားမထည့်ရသေးပါ။'}
            </p>
          </div>
        ))}
      </div>

      {selected && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4">
          <h3 className="font-semibold">Edit Selected Subtitle</h3>

          <textarea
            value={selected.text}
            onChange={(event) =>
              updateCue(selected.id, 'text', event.target.value)
            }
            rows={3}
            placeholder="မြန်မာစာတန်းထိုး ထည့်ပါ..."
            className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm leading-6"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-2 block text-xs text-gray-400">
                Start Time (sec)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={selected.start}
                onChange={(event) =>
                  updateCue(
                    selected.id,
                    'start',
                    Math.max(0, Number(event.target.value))
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs text-gray-400">
                End Time (sec)
              </label>
              <input
                type="number"
                min={selected.start}
                step="0.1"
                value={selected.end}
                onChange={(event) =>
                  updateCue(
                    selected.id,
                    'end',
                    Math.max(selected.start, Number(event.target.value))
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm"
              />
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4">
        <h3 className="font-semibold">Subtitle Appearance</h3>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label>Font Size</label>
            <span className="text-purple-300">{fontSize}px</span>
          </div>
          <input
            type="range"
            min="16"
            max="64"
            value={fontSize}
            onChange={(event) => setFontSize(Number(event.target.value))}
            className="w-full accent-purple-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-2 block text-xs text-gray-400">
              Font Color
            </label>
            <input
              type="color"
              value={fontColor}
              onChange={(event) => setFontColor(event.target.value)}
              className="h-11 w-full cursor-pointer rounded-lg bg-transparent"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-gray-400">
              Position
            </label>
            <select
              value={position}
              onChange={(event) =>
                setPosition(event.target.value as SubtitlePosition)
              }
              className="w-full rounded-lg border border-white/10 bg-[#191925] p-3 text-sm"
            >
              <option value="top">Top</option>
              <option value="center">Center</option>
              <option value="bottom">Bottom</option>
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between text-sm">
          Background Box
          <input
            type="checkbox"
            checked={background}
            onChange={(event) => setBackground(event.target.checked)}
            className="accent-purple-500"
          />
        </label>

        <label className="flex items-center justify-between text-sm">
          Text Outline
          <input
            type="checkbox"
            checked={outline}
            onChange={(event) => setOutline(event.target.checked)}
            className="accent-purple-500"
          />
        </label>

        <label className="flex items-center justify-between text-sm">
          Show Preview
          <input
            type="checkbox"
            checked={previewText}
            onChange={(event) => setPreviewText(event.target.checked)}
            className="accent-purple-500"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => downloadFile(srtContent, 'subtitles.srt')}
          className="rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold"
        >
          Export SRT
        </button>

        <button
          type="button"
          onClick={() =>
            downloadFile(
              subtitles.filter((item) => item.text.trim()).map((item) => item.text.trim()).join('\n'),
              'subtitles.txt'
            )
          }
          className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold"
        >
          Export TXT
        </button>
      </div>

      <p className="text-xs leading-5 text-gray-500">
        မှတ်ချက်။ Subtitle ပြင်ဆင်ခြင်း၊ Preview နှင့် SRT/TXT ဖိုင်ထုတ်ခြင်းအပြင်
        Export Studio တွင် Include Subtitles ဖွင့်ထားပါက FFmpeg ဖြင့် Video ပေါ် Burn-in လုပ်နိုင်ပါတယ်။
        Backend တွင် libass နှင့် Noto Sans Myanmar Font ရှိရန် လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
