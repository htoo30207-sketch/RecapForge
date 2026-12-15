
export interface ImportedVideo {
  file: File;
  name: string;
  size: number;
  type: string;
  duration: number;
  previewUrl: string;
}

const MAX_VIDEO_SIZE = 2 * 1024 * 1024 * 1024;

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
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown size';
  }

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
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(remainingSeconds).padStart(2, '0');

  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${mm}:${ss}`
    : `${mm}:${ss}`;
}

export async function importVideo(file: File): Promise<ImportedVideo> {
  if (!file) {
    throw new Error('Please select a video file');
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  const resolvedMimeType = MIME_BY_EXTENSION[extension ?? ''] ||
    file.type.split(';')[0].trim().toLowerCase();

  if (!SUPPORTED_TYPES.includes(resolvedMimeType)) {
    throw new Error('Unsupported video format. Use MP4, WebM, MOV or MKV.');
  }

  if (file.size > MAX_VIDEO_SIZE) {
    throw new Error('Video exceeds the 2 GB import limit.');
  }

  if (file.size === 0) {
    throw new Error('The selected video file is empty.');
  }

  const previewUrl = URL.createObjectURL(file);

  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;

      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Unable to read video metadata.'));
      }, 60000);

      const cleanup = () => {
        window.clearTimeout(timeout);
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      };

      video.onloadedmetadata = () => {
        const value = video.duration;
        cleanup();

        if (!Number.isFinite(value) || value <= 0) {
          reject(new Error('Invalid video duration.'));
          return;
        }

        resolve(value);
      };

      video.onerror = () => {
        cleanup();
        reject(new Error('Unable to open this video file.'));
      };

      video.src = previewUrl;
    });

    return {
      file,
      name: file.name,
      size: file.size,
      type: resolvedMimeType,
      duration,
      previewUrl
    };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}
