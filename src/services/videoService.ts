export interface ImportedVideo {
  // Keep the original upload for extraction and final export.
  file: File;
  name: string;
  size: number;
  type: string;
  duration: number;
  // Browser-compatible rendition used only by video previews.
  previewUrl: string;
  previewWasTranscoded: boolean;
}

const MAX_VIDEO_SIZE = 2 * 1024 * 1024 * 1024;
const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\\/+$/, '');

const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska'
};

const SUPPORTED_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska'
];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unknown size';
  const units = ['Bytes', 'KB', 'MB', 'GB'];
  let size = bytes;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }
  return `${size.toFixed(2)} ${units[index]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(remainingSeconds).padStart(2, '0');
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${mm}:${ss}`
    : `${mm}:${ss}`;
}

function readPlayableVideoDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Browser could not decode a preview frame.'));
    }, 15000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.onloadeddata = null;
      video.oncanplay = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    const finish = () => {
      const duration = video.duration;
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Invalid video duration.'));
        return;
      }
      resolve(duration);
    };

    video.onloadeddata = finish;
    video.oncanplay = finish;
    video.onerror = () => {
      cleanup();
      reject(new Error('This browser cannot decode the uploaded video codec.'));
    };
    video.src = url;
    video.load();
  });
}

async function transcodePreview(file: File): Promise<{ url: string; duration: number }> {
  const response = await fetch(`${API_URL}/api/media/preview-transcode`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name)
    },
    body: file
  });

  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(
      result?.error ||
      `Server က Preview MP4 ပြောင်းမပေးနိုင်ပါ။ (HTTP ${response.status})`
    );
  }

  const blob = await response.blob();
  if (!blob.size || blob.type !== 'video/mp4') {
    throw new Error('Server မှရရှိသော Preview ဖိုင်သည် MP4 မဟုတ်ပါ။');
  }

  const url = URL.createObjectURL(blob);
  try {
    const duration = await readPlayableVideoDuration(url);
    return { url, duration };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function importVideo(file: File): Promise<ImportedVideo> {
  if (!file) throw new Error('Please select a video file');

  const extension = file.name.split('.').pop()?.toLowerCase();
  const resolvedMimeType = MIME_BY_EXTENSION[extension ?? ''] ||
    file.type.split(';')[0].trim().toLowerCase();

  if (!SUPPORTED_TYPES.includes(resolvedMimeType)) {
    throw new Error('Unsupported video format. Use MP4, WebM, MOV or MKV.');
  }
  if (file.size > MAX_VIDEO_SIZE) {
    throw new Error('Video exceeds the 2 GB import limit.');
  }
  if (file.size === 0) throw new Error('The selected video file is empty.');

  const originalUrl = URL.createObjectURL(file);
  try {
    try {
      // A decoded frame, not metadata alone, confirms that Android Chrome can
      // actually display the original codec.
      const duration = await readPlayableVideoDuration(originalUrl);
      return {
        file,
        name: file.name,
        size: file.size,
        type: resolvedMimeType,
        duration,
        previewUrl: originalUrl,
        previewWasTranscoded: false
      };
    } catch {
      // Keep the original File untouched. Only create a compatible preview copy.
      const converted = await transcodePreview(file);
      URL.revokeObjectURL(originalUrl);
      return {
        file,
        name: file.name,
        size: file.size,
        type: resolvedMimeType,
        duration: converted.duration,
        previewUrl: converted.url,
        previewWasTranscoded: true
      };
    }
  } catch (error) {
    URL.revokeObjectURL(originalUrl);
    throw error;
  }
}
