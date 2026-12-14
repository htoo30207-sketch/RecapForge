
import { useRef, useState } from 'react';

interface VideoPreviewPanelProps {
  videoUrl?: string;
  onTimeUpdate?: (currentTime: number) => void;
  onDurationChange?: (duration: number) => void;
}

export default function VideoPreviewPanel({
  videoUrl,
  onTimeUpdate,
  onDurationChange,
}: VideoPreviewPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds)) return '00:00';

    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);

    return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
  };

  const togglePlayback = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      try {
        await video.play();
      } catch {
        setPlaying(false);
      }
    } else {
      video.pause();
    }
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = value;
    setCurrentTime(value);
    onTimeUpdate?.(value);
  };

  const handleVolume = (value: number) => {
    const video = videoRef.current;
    setVolume(value);

    if (video) {
      video.volume = value;
      video.muted = value === 0;
      setMuted(value === 0);
    }
  };

  const handleSpeed = (value: number) => {
    const video = videoRef.current;
    setSpeed(value);

    if (video) {
      video.playbackRate = value;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !video.muted;
    setMuted(video.muted);
  };

  const enterFullscreen = async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      if (video.requestFullscreen) {
        await video.requestFullscreen();
      }
    } catch {
      // Fullscreen may not be supported by every browser.
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div>
        <h2 className="text-xl font-bold">Video Preview Studio</h2>
        <p className="mt-1 text-sm text-gray-400">
          Imported Video ကို Preview ကြည့်ရှုပါ။
        </p>
      </div>

      <div className="relative overflow-hidden rounded-xl bg-black">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            className="max-h-[520px] w-full object-contain"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const time = event.currentTarget.currentTime;
              setCurrentTime(time);
              onTimeUpdate?.(time);
            }}
            onLoadedMetadata={(event) => {
              const length = event.currentTarget.duration;
              setDuration(length);
              onDurationChange?.(length);
            }}
          />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center p-6 text-center">
            <span className="text-5xl">🎬</span>
            <p className="mt-4 font-semibold">No Video Selected</p>
            <p className="mt-1 text-sm text-gray-500">
              Video Import Panel မှာ Video ရွေးချယ်ပါ။
            </p>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-xl bg-white/5 p-4">
        <div className="flex items-center justify-between text-xs tabular-nums text-gray-400">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>

        <input
          type="range"
          min="0"
          max={duration || 0}
          step="0.1"
          value={Math.min(currentTime, duration || 0)}
          disabled={!videoUrl || !duration}
          onChange={(event) =>
            handleSeek(Number(event.target.value))
          }
          className="w-full accent-purple-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSeek(Math.max(0, currentTime - 10))}
              disabled={!videoUrl}
              className="rounded-lg bg-white/10 px-3 py-2 text-sm disabled:opacity-40"
            >
              -10s
            </button>

            <button
              type="button"
              onClick={togglePlayback}
              disabled={!videoUrl}
              className="rounded-xl bg-purple-600 px-6 py-3 font-semibold disabled:opacity-40"
            >
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>

            <button
              type="button"
              onClick={() =>
                handleSeek(Math.min(duration, currentTime + 10))
              }
              disabled={!videoUrl}
              className="rounded-lg bg-white/10 px-3 py-2 text-sm disabled:opacity-40"
            >
              +10s
            </button>
          </div>

          <button
            type="button"
            onClick={enterFullscreen}
            disabled={!videoUrl}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm disabled:opacity-40"
          >
            ⛶ Fullscreen
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-xl bg-white/5 p-4">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold">Volume</label>
            <span className="text-xs text-purple-300">
              {Math.round(volume * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              disabled={!videoUrl}
              className="text-lg"
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(event) =>
                handleVolume(Number(event.target.value))
              }
              className="w-full accent-purple-500"
            />
          </div>
        </div>

        <div className="space-y-2 rounded-xl bg-white/5 p-4">
          <label className="text-sm font-semibold">
            Playback Speed
          </label>

          <select
            value={speed}
            onChange={(event) =>
              handleSpeed(Number(event.target.value))
            }
            className="w-full rounded-lg border border-white/10 bg-[#191925] p-2 text-sm"
          >
            <option value="0.25">0.25x</option>
            <option value="0.5">0.5x</option>
            <option value="0.75">0.75x</option>
            <option value="1">1x Normal</option>
            <option value="1.25">1.25x</option>
            <option value="1.5">1.5x</option>
            <option value="2">2x</option>
          </select>
        </div>
      </div>

      <p className="text-xs leading-5 text-gray-500">
        မှတ်ချက်။ ဒီ Panel က Browser ထဲမှာ Video Preview နှင့်
        Playback ကို လုပ်ဆောင်ပေးပါတယ်။ Timeline Editing၊
        Subtitle Burn-in နှင့် Final Video Export အတွက်
        အခြား Video Processing စနစ်များ ချိတ်ဆက်ရန် လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
