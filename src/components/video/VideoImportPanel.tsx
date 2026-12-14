
import { useEffect, useState } from 'react';

interface VideoImportPanelProps {
  onVideoSelected: (file: File) => void;
}

const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;

const ACCEPTED_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
];

export default function VideoImportPanel({
  onVideoSelected,
}: VideoImportPanelProps) {
  const [video, setVideo] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFile = (file?: File) => {
    if (!file) return;

    setError('');

    const validExtension = /\.(mp4|webm|mov|mkv)$/i.test(file.name);
    const validType =
      ACCEPTED_TYPES.includes(file.type) || validExtension;

    if (!validType) {
      setError('MP4, WebM, MOV, MKV ဖိုင်များသာ ရွေးချယ်နိုင်ပါတယ်။');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError('Video ဖိုင်အရွယ်အစား 2GB ထက် မကျော်ရပါ။');
      return;
    }

    const url = URL.createObjectURL(file);

    setVideo(file);
    setPreviewUrl(url);
    onVideoSelected(file);
  };

  const formatSize = (bytes: number) => {
    return bytes >= 1024 ** 3
      ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
      : `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  };

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#15151f] p-5">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-white">
          Import Movie Video
        </h2>
        <p className="mt-1 text-sm text-gray-400">
          Recap ပြုလုပ်မယ့် Video ဖိုင်ကို ရွေးချယ်ပါ။
        </p>
      </div>

      <label className="flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-violet-500/40 bg-violet-500/5 p-6 text-center transition hover:border-violet-400 hover:bg-violet-500/10">
        <span className="mb-3 text-4xl">🎬</span>

        <span className="font-semibold text-white">
          Choose Video File
        </span>

        <span className="mt-2 text-xs text-gray-400">
          MP4 · WebM · MOV · MKV
        </span>

        <span className="mt-1 text-xs text-gray-500">
          Maximum file size: 2GB
        </span>

        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mkv"
          className="hidden"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
      </label>

      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {video && previewUrl && (
        <div className="mt-5">
          <h3 className="mb-3 font-semibold text-white">
            Video Preview
          </h3>

          <video
            src={previewUrl}
            controls
            playsInline
            className="w-full rounded-xl bg-black"
          />

          <div className="mt-3 rounded-lg bg-white/5 p-3">
            <p className="break-all text-sm font-medium text-white">
              {video.name}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              File Size: {formatSize(video.size)}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
