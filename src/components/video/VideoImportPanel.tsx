
import { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';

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
    return (
    <section className="panel video-import-panel">
      <div className="section-heading">
        <div>
          <h2>Import Movie Video</h2>
          <p>Recap ပြုလုပ်မယ့် Video ဖိုင်ကို ရွေးချယ်ပါ။</p>
        </div>
      </div>

      <label
        className="pm-upload-box video-import-dropzone"
        onDragOver={(event) => {
          event.preventDefault();
          event.currentTarget.classList.add('is-dragging');
        }}
        onDragLeave={(event) => {
          event.currentTarget.classList.remove('is-dragging');
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.currentTarget.classList.remove('is-dragging');
          handleFile(event.dataTransfer.files?.[0]);
        }}
      >
        <span className="pm-upload-plus" aria-hidden="true">
          <Upload size={25} strokeWidth={2.2} />
        </span>
        <h3>{video ? video.name : 'Choose Movie Video'}</h3>
        <p>ဒီဘောင်ကိုနှိပ်ပါ၊ သို့မဟုတ် Video ဖိုင်ကို ဒီနေရာသို့ ဆွဲထည့်ပါ</p>
        <span className="pm-upload-formats">MP4 · MOV · MKV · WebM</span>
        <span className="pm-upload-select-label">Select Video</span>
        <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mkv"
          className="sr-only"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
      </label>

      <p className="video-import-limit">Maximum file size: 2GB</p>

      {error && (
        <p className="video-import-error" role="alert">{error}</p>
      )}

      {video && previewUrl && (
        <div className="video-import-preview">
          <h3>Video Preview</h3>
          <video
            src={previewUrl}
            controls
            playsInline
            className="w-full rounded-lg bg-black"
          />
          <div className="video-import-file-info">
            <p className="break-all">{video.name}</p>
            <p>File Size: {formatSize(video.size)}</p>
          </div>
        </div>
      )}
    </section>
  );
}
