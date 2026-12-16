
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Film,
  LayoutDashboard,
  FolderOpen,
  Clapperboard,
  Languages,
  Mic2,
  Subtitles,
  Scissors,
  Settings,
  Search,
  Bell,
  Plus,
  Clock3,
  Video,
  WandSparkles,
  ChevronRight,
  Menu,
  X,
  Download,
  Sparkles,
  Youtube,
  Smartphone,
  History,
  Bookmark,
  CircleHelp,
  SlidersHorizontal,
  FileText,
  MonitorPlay,
  Crown,
  CheckCircle2,
  MoreHorizontal,
} from 'lucide-react';

import ProjectManager from './components/projects/ProjectManager';
import SceneDetector from './components/SceneDetector';
import ScriptStudio from './components/ScriptStudio';
import BurmeseSubtitleStudio from './components/subtitle/BurmeseSubtitleStudio';
import TTSVoicePanel from './components/voice/TTSVoicePanel';
import VideoEffectsPanel, { type VideoEffectsSettings } from './components/editor/VideoEffectsPanel';
import ExportStudioPanel, { type ExportSettings } from './components/export/ExportStudioPanel';
import { projectService } from './services/projectService';
import type { ImportedVideo } from './services/videoService';
import type { RecapProject } from './types/project';

type ToolItem = {
  title: string;
  description: string;
  icon: typeof Film;
  color: string;
  category: string;
  page: string;
};

const tools: ToolItem[] = [
  {
    title: '1. Upload Video',
    description: 'Create or open a project, then upload the movie video.',
    icon: FolderOpen,
    color: 'purple',
    category: 'STEP 1',
    page: 'My Projects',
  },
  {
    title: '2. Original Script & Hook',
    description: 'Extract the original script; Burmese translation and Opening Hook are generated and saved automatically.',
    icon: FileText,
    color: 'pink',
    category: 'STEP 2',
    page: 'Script Studio',
  },
  {
    title: '3. Voice Over',
    description: 'Generate narration from the automatically saved Burmese Scene Scripts.',
    icon: Mic2,
    color: 'orange',
    category: 'STEP 3',
    page: 'Voice Studio',
  },
  {
    title: '4. Video Editor',
    description: 'Edit subtitles, blur, logo, watermark, ratio, zoom and position.',
    icon: Scissors,
    color: 'cyan',
    category: 'STEP 4',
    page: 'Video Editor',
  },
  {
    title: '5. Final Export',
    description: 'Render and download the finished MP4 video.',
    icon: Download,
    color: 'yellow',
    category: 'STEP 5',
    page: 'Export Studio',
  },
];

const styles = [
  'Storytelling Style',
  'Direct Narration Style',
  'Action Style',
  'Emotional Style',
  'Mystery & Suspense Style',
  'Comedy Style',
  'Epic Fantasy Style',
  'Revenge & Dark Style',
  'Fast-Paced TikTok Style',
  'Movie Recap Style',
  'Story Recap Style',
];


const VOICE_ASSET_DB = 'recapforge-project-assets';
const VOICE_ASSET_STORE = 'voice-audio';

type SavedVoiceAsset = {
  projectId: string;
  blob: Blob;
  fileName: string;
  updatedAt: number;
};

function openVoiceAssetDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('ဒီ Browser မှာ IndexedDB ကို မရရှိပါ။'));
      return;
    }
    const request = indexedDB.open(VOICE_ASSET_DB, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(VOICE_ASSET_STORE)) {
        database.createObjectStore(VOICE_ASSET_STORE, { keyPath: 'projectId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Project Asset Database ကို ဖွင့်မရပါ။'));
  });
}

type SceneVoiceClip = { start: number; buffer: AudioBuffer; text: string; id: string };

async function composeSceneVoiceTimeline(clips: SceneVoiceClip[]): Promise<{ blob: Blob; cues: Array<{ id: string; start: number; end: number; text: string }> }> {
  if (!clips.length) throw new Error('Scene အသံဖိုင် မရရှိပါ။');
  const sampleRate = 48000;
  let cursor = 0;
  const placements = clips.map((clip, index) => {
    const start = Math.max(clip.start, cursor);
    const nextOriginalStart = clips[index + 1]?.start;
    const available = Number.isFinite(nextOriginalStart)
      ? Math.max(0, Number(nextOriginalStart) - start - 0.04)
      : Number.POSITIVE_INFINITY;
    let playbackRate = 1;
    if (clip.buffer.duration > available && available > 0) {
      playbackRate = Math.min(1.18, clip.buffer.duration / available);
    }
    const duration = clip.buffer.duration / playbackRate;
    const end = start + duration;
    cursor = end + 0.04;
    return { clip, start, end, playbackRate };
  });
  const totalDuration = Math.max(1, placements[placements.length - 1].end + 0.08);
  if (totalDuration > 600) throw new Error('Scene အသံပေါင်းချိန် ၁၀ မိနစ်ကျော်နေပါတယ်။ Export Duration ကို စစ်ပြီး Script ကို အပိုင်းခွဲပါ။');
  const offline = new OfflineAudioContext(1, Math.ceil(totalDuration * sampleRate), sampleRate);
  for (const item of placements) {
    const source = offline.createBufferSource();
    source.buffer = item.clip.buffer;
    source.playbackRate.value = item.playbackRate;
    source.connect(offline.destination);
    source.start(item.start);
  }
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  const pcmBytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(pcmBytes);
  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  const cues = placements.map(({ clip, start, end }) => ({
    id: clip.id,
    start,
    end: Math.max(start + 0.2, end),
    text: clip.text
  }));
  return { blob: new Blob([pcmBytes], { type: 'audio/wav' }), cues };
}

async function saveVoiceAsset(projectId: string, blob: Blob, fileName: string): Promise<void> {
  const database = await openVoiceAssetDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(VOICE_ASSET_STORE, 'readwrite');
      transaction.objectStore(VOICE_ASSET_STORE).put({
        projectId,
        blob,
        fileName,
        updatedAt: Date.now(),
      } satisfies SavedVoiceAsset);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Voice Audio ကို သိမ်းမရပါ။'));
      transaction.onabort = () => reject(transaction.error || new Error('Voice Audio သိမ်းဆည်းမှု ပျက်သွားပါတယ်။'));
    });
  } finally {
    database.close();
  }
}

async function loadVoiceAsset(projectId: string): Promise<SavedVoiceAsset | null> {
  const database = await openVoiceAssetDatabase();
  try {
    return await new Promise<SavedVoiceAsset | null>((resolve, reject) => {
      const transaction = database.transaction(VOICE_ASSET_STORE, 'readonly');
      const request = transaction.objectStore(VOICE_ASSET_STORE).get(projectId);
      request.onsuccess = () => resolve((request.result as SavedVoiceAsset | undefined) || null);
      request.onerror = () => reject(request.error || new Error('Saved Voice Audio ကို ဖတ်မရပါ။'));
    });
  } finally {
    database.close();
  }
}

function StudioApp({ onLogout, apiUrl }: { onLogout: () => void; apiUrl: string }) {
  const [activePage, setActivePage] = useState('Dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedStyle, setSelectedStyle] = useState(() => {
    try { return localStorage.getItem('recapforge:selected-script-style') || 'Direct Narration Style'; }
    catch { return 'Direct Narration Style'; }
  });
  const [selectedTone, setSelectedTone] = useState(() => {
    try { return localStorage.getItem('recapforge:selected-voice-tone') || 'Deep'; }
    catch { return 'Deep'; }
  });
  const [selectedVoiceSpeaker, setSelectedVoiceSpeaker] = useState(() => {
    try { return localStorage.getItem('recapforge:selected-voice-speaker') || 'my-MM-ThihaNeural'; }
    catch { return 'my-MM-ThihaNeural'; }
  });
  const [showStyles, setShowStyles] = useState(false);
  const [projects, setProjects] = useState<RecapProject[]>([]);

  const [importedVideo, setImportedVideo] =
    useState<ImportedVideo | null>(null);

  const [activeVideoProject, setActiveVideoProject] =
    useState<RecapProject | null>(null);
  const [subtitleCues, setSubtitleCues] = useState<
    Array<{ id: string; start: number; end: number; text: string }>
  >([]);
  const [subtitleAppearance, setSubtitleAppearance] = useState({
    fontSize: 32,
    fontColor: '#ffffff',
    background: true,
    position: 'bottom' as 'top' | 'center' | 'bottom',
    outline: true
  });
  const [importedBurmeseScenes, setImportedBurmeseScenes] = useState<
    Array<{ id: string; start: number; end: number; text: string }>
  >([]);
  const [scriptWorkflowStatus, setScriptWorkflowStatus] = useState({
    originalScriptReady: false,
    hookReady: false,
    hookText: '',
    mainStoryReady: true,
    extracting: false,
    generatingRecap: false,
  });
  const [workflowNotice, setWorkflowNotice] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');
  const [voiceGenerating, setVoiceGenerating] = useState(false);
  const [voiceProgress, setVoiceProgress] = useState(0);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState('');
  const [voiceAudioBlob, setVoiceAudioBlob] = useState<Blob | null>(null);
  const [voiceAudioName, setVoiceAudioName] = useState('recapforge-voice.mp3');
  const [exportMusicFile, setExportMusicFile] = useState<File | null>(null);
  const [exportLogoFile, setExportLogoFile] = useState<File | null>(null);
  const importedSubtitleCues = useMemo(
    () => importedBurmeseScenes.map((scene) => ({ ...scene })),
    [importedBurmeseScenes]
  );
  const importedVoiceText = useMemo(() => {
    const storyText = [...importedBurmeseScenes]
      .sort((a, b) => a.start - b.start)
      .map((scene) => scene.text)
      .join('\n');
    return [scriptWorkflowStatus.hookText.trim(), storyText].filter(Boolean).join('\n');
  }, [importedBurmeseScenes, scriptWorkflowStatus.hookText]);
  const [videoEffects, setVideoEffects] =
    useState<VideoEffectsSettings | null>(null);
  const [exportSettings, setExportSettings] =
    useState<ExportSettings | null>(null);
  const exportPlatform = exportSettings?.platform || 'youtube';
  const [exportNotice, setExportNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportDownloadUrl, setExportDownloadUrl] = useState('');
  const [exportDownloadName, setExportDownloadName] = useState('recapforge-export.mp4');

  useEffect(() => {
    const projectId = activeVideoProject?.id;
    if (!projectId) return;
    try {
      const savedEffects = localStorage.getItem(`recapforge-video-effects-${projectId}`);
      setVideoEffects(savedEffects ? JSON.parse(savedEffects) as VideoEffectsSettings : null);
      const savedExportSettings = localStorage.getItem(`recapforge-export-settings-${projectId}`);
      setExportSettings(savedExportSettings ? JSON.parse(savedExportSettings) as ExportSettings : null);
    } catch (error) {
      console.warn('Saved project editor/export settings could not be restored:', error);
      setVideoEffects(null);
      setExportSettings(null);
    }
  }, [activeVideoProject?.id]);

  useEffect(() => {
    const projectId = activeVideoProject?.id;
    if (!projectId || !videoEffects) return;
    try {
      localStorage.setItem(`recapforge-video-effects-${projectId}`, JSON.stringify(videoEffects));
    } catch (error) {
      console.warn('Video Editor settings could not be saved:', error);
    }
  }, [activeVideoProject?.id, videoEffects]);

  useEffect(() => {
    const projectId = activeVideoProject?.id;
    if (!projectId || !exportSettings) return;
    try {
      localStorage.setItem(`recapforge-export-settings-${projectId}`, JSON.stringify(exportSettings));
    } catch (error) {
      console.warn('Export settings could not be saved:', error);
    }
  }, [activeVideoProject?.id, exportSettings]);

  useEffect(() => {
    return () => {
      if (importedVideo?.previewUrl) {
        URL.revokeObjectURL(importedVideo.previewUrl);
      }
    };
  }, [importedVideo]);

  async function generateVideoExport(settings: ExportSettings) {
    if (!activeVideoProject?.id || !importedVideo?.file) {
      setExportNotice('Export မလုပ်မီ My Projects မှ Project တစ်ခုဖွင့်ပြီး Video ကို Import လုပ်ပါ။');
      return;
    }
    setExporting(true);
    setExportNotice('FFmpeg က Video ကို Render လုပ်နေပါတယ်။ Video အရှည်နှင့် Server စွမ်းဆောင်ရည်ပေါ်မူတည်ပြီး အချိန်ယူနိုင်ပါတယ်။');
    try {
      let logoToken = '';
      if (videoEffects?.logoEnabled) {
        if (!exportLogoFile) throw new Error('Image Logo ဖွင့်ထားပါတယ်။ Video Editor မှာ PNG, JPG သို့မဟုတ် WebP Logo ပုံကို ရွေးပါ။');
        const logoResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-logo`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': exportLogoFile.type || 'image/png' },
          body: exportLogoFile
        });
        if (!logoResponse.ok) {
          const data = await logoResponse.json().catch(() => ({}));
          throw new Error(data.error || `Image Logo ပြင်ဆင်မရပါ။ HTTP ${logoResponse.status}`);
        }
        const logoData = await logoResponse.json();
        logoToken = String(logoData.logoToken || '');
        if (!logoToken) throw new Error('Image Logo Export Token မရရှိပါ။');
      }

      let musicToken = '';
      if (settings.includeMusic) {
        if (!exportMusicFile) {
          throw new Error('Background Music ဖွင့်ထားပါတယ်။ Export Studio မှာ Audio ဖိုင်တစ်ခု ရွေးပါ။');
        }
        const musicResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-music`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': exportMusicFile.type || 'audio/mpeg' },
          body: exportMusicFile
        });
        if (!musicResponse.ok) {
          const data = await musicResponse.json().catch(() => ({}));
          throw new Error(data.error || `Background Music ပြင်ဆင်မရပါ။ HTTP ${musicResponse.status}`);
        }
        const musicData = await musicResponse.json();
        musicToken = String(musicData.musicToken || '');
        if (!musicToken) throw new Error('Music Export Token မရရှိပါ။');
      }

      let voiceToken = '';
      if (settings.includeVoice) {
        if (!voiceAudioBlob?.size) {
          throw new Error('Include Voice ဖွင့်ထားပါတယ်။ Voice Studio မှာ Thiha သို့မဟုတ် Nilar အသံကို အရင် Generate လုပ်ပါ။');
        }
        const voiceResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-voice`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': voiceAudioBlob.type || 'audio/mpeg' },
          body: voiceAudioBlob
        });
        if (!voiceResponse.ok) {
          const data = await voiceResponse.json().catch(() => ({}));
          throw new Error(data.error || `TTS အသံကို Export အတွက် ပြင်ဆင်မရပါ။ HTTP ${voiceResponse.status}`);
        }
        const voiceData = await voiceResponse.json();
        voiceToken = String(voiceData.voiceToken || '');
        if (!voiceToken) throw new Error('TTS Export Token မရရှိပါ။');
      }

      let subtitleToken = '';
      if (settings.includeSubtitles) {
        const exportableSubtitleCues = subtitleCues.filter((cue) =>
          cue.text.trim() && Number.isFinite(cue.start) && Number.isFinite(cue.end) &&
          cue.start >= 0 && cue.end > cue.start
        );
        if (exportableSubtitleCues.length === 0) {
          throw new Error('Subtitle Burn-in ဖွင့်ထားပါတယ်။ Subtitle Editor မှာ စာသားနဲ့ Timing ပါတဲ့ Subtitle အရင်ထည့်ပါ။');
        }
        const subtitleResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-subtitles`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cues: exportableSubtitleCues, appearance: subtitleAppearance })
        });
        if (!subtitleResponse.ok) {
          const data = await subtitleResponse.json().catch(() => ({}));
          throw new Error(data.error || `Subtitle ပြင်ဆင်မရပါ။ HTTP ${subtitleResponse.status}`);
        }
        const subtitleData = await subtitleResponse.json();
        subtitleToken = String(subtitleData.subtitleToken || '');
        if (!subtitleToken) throw new Error('Subtitle Export Token မရရှိပါ။');
      }

      // Upload the source video in 32 MB chunks. Cloudflare Pages Free has
      // a 100 MB request-body limit, so sending a full movie in one request
      // makes large exports fail before the backend can render them.
      const uploadInitResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-upload`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: importedVideo.file.name,
          contentType: importedVideo.file.type || 'video/mp4',
          size: importedVideo.file.size
        })
      });
      if (!uploadInitResponse.ok) {
        const data = await uploadInitResponse.json().catch(() => ({}));
        throw new Error(data.error || `Video Upload ပြင်ဆင်မရပါ။ HTTP ${uploadInitResponse.status}`);
      }
      const uploadInit = await uploadInitResponse.json() as {
        success?: boolean;
        uploadId?: string;
        chunkSizeBytes?: number;
        totalBytes?: number;
      };
      const uploadId = String(uploadInit.uploadId || '');
      const chunkSizeBytes = Number(uploadInit.chunkSizeBytes);
      if (!uploadInit.success || !uploadId || !Number.isSafeInteger(chunkSizeBytes) ||
          chunkSizeBytes <= 0 || chunkSizeBytes > 32 * 1024 * 1024 ||
          Number(uploadInit.totalBytes) !== importedVideo.file.size) {
        throw new Error('Backend မှ Video Upload Session မှန်ကန်စွာ မရရှိပါ။');
      }

      for (let offset = 0; offset < importedVideo.file.size; offset += chunkSizeBytes) {
        const chunkEnd = Math.min(importedVideo.file.size, offset + chunkSizeBytes);
        const chunk = importedVideo.file.slice(offset, chunkEnd);
        let chunkUploaded = false;
        let lastChunkError: Error | null = null;
        for (let attempt = 0; attempt < 2 && !chunkUploaded; attempt++) {
          try {
            const chunkResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-upload/${uploadId}`, {
              method: 'PUT',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Range': `bytes ${offset}-${chunkEnd - 1}/${importedVideo.file.size}`
              },
              body: chunk,
              signal: AbortSignal.timeout(180000)
            });
            const chunkResult = await chunkResponse.json().catch(() => ({})) as {
              success?: boolean;
              receivedBytes?: number;
              totalBytes?: number;
              retryable?: boolean;
              error?: string;
            };
            if (!chunkResponse.ok) {
              const error = new Error(chunkResult.error || `Video Upload မအောင်မြင်ပါ။ HTTP ${chunkResponse.status}`);
              if (attempt === 0 && (chunkResult.retryable || chunkResponse.status === 408 ||
                  chunkResponse.status === 429 || chunkResponse.status >= 500)) {
                lastChunkError = error;
                continue;
              }
              throw error;
            }
            if (!chunkResult.success || Number(chunkResult.receivedBytes) !== chunkEnd ||
                Number(chunkResult.totalBytes) !== importedVideo.file.size) {
              throw new Error('Video Upload အပိုင်းတစ်ခု မပြည့်စုံပါ။ ပြန်ကြိုးစားပါ။');
            }
            chunkUploaded = true;
            lastChunkError = null;
          } catch (error) {
            lastChunkError = error instanceof Error ? error : new Error('Video Upload မအောင်မြင်ပါ။');
            if (attempt === 1) throw lastChunkError;
          }
        }
        if (!chunkUploaded) throw lastChunkError || new Error('Video Upload မပြည့်စုံပါ။');
        const uploadPercent = Math.round((chunkEnd / importedVideo.file.size) * 100);
        setExportNotice(`မူရင်း Video ကို Backend ဆီ Upload လုပ်နေပါတယ်။ ${uploadPercent}% ပြီးပါပြီ။`);
      }
      setExportNotice('မူရင်း Video Upload ပြီးပါပြီ။ FFmpeg က Video ကို Render လုပ်နေပါတယ်။ အချိန်အနည်းငယ် စောင့်ပါ။');

      const response = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-File-Name': encodeURIComponent(importedVideo.file.name),
          'X-Export-Duration': String(settings.duration),
          'X-Export-Resolution': settings.resolution,
          'X-Export-Format': settings.format,
          'X-Export-Quality': settings.quality,
          'X-Music-Volume': String(settings.musicVolume ?? 15),
          'X-Logo-Opacity': String(videoEffects?.logoOpacity ?? 85),
          'X-Logo-Position': String(videoEffects?.logoPosition ?? 'bottom-right'),
          'X-Export-Platform': settings.platform,
          'X-Effect-Ratio': String(videoEffects?.aspectRatio ?? 'platform'),
          'X-Effect-Brightness': String(videoEffects?.brightness ?? 100),
          'X-Effect-Contrast': String(videoEffects?.contrast ?? 100),
          'X-Effect-Saturation': String(videoEffects?.saturation ?? 100),
          'X-Effect-Blur': String(videoEffects?.blur ?? 0),
          'X-Effect-Rotation': String(videoEffects?.rotation ?? 0),
          'X-Effect-Flip-Horizontal': String(videoEffects?.flipHorizontal ?? false),
          'X-Effect-Flip-Vertical': String(videoEffects?.flipVertical ?? false),
          'X-Effect-Zoom': String(videoEffects?.zoom ?? 100),
          'X-Effect-Position-X': String(videoEffects?.positionX ?? 0),
          'X-Effect-Position-Y': String(videoEffects?.positionY ?? 0),
          'X-Effect-Watermark-Enabled': String(videoEffects?.watermarkEnabled ?? false),
          'X-Effect-Watermark-Text': encodeURIComponent(videoEffects?.watermarkText ?? ''),
          'X-Effect-Watermark-Position': String(videoEffects?.watermarkPosition ?? 'bottom-right'),
          'X-Effect-Watermark-Opacity': String(videoEffects?.watermarkOpacity ?? 70),
          ...(subtitleToken ? { 'X-Subtitle-Token': subtitleToken } : {}),
          ...(voiceToken ? { 'X-Voice-Token': voiceToken } : {}),
          ...(musicToken ? { 'X-Music-Token': musicToken } : {}),
          ...(logoToken ? { 'X-Logo-Token': logoToken } : {})
        },
        body: JSON.stringify({ uploadId }),
        signal: AbortSignal.timeout(45 * 60 * 1000)
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Video Export မအောင်မြင်ပါ။ HTTP ${response.status}`);
      }
      const exportData = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(exportData.error || `Video Export မအောင်မြင်ပါ။ HTTP ${response.status}`);
      }
      const downloadToken = String(exportData.downloadToken || '');
      if (!/^[0-9a-f-]{36}$/i.test(downloadToken)) {
        throw new Error('Export ပြီးပါပြီ၊ ဒါပေမဲ့ Download Token မမှန်ပါ။ ပြန် Export လုပ်ပါ။');
      }

      const downloadResponse = await fetch(
        `${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-download/${downloadToken}`,
        {
          method: 'GET',
          credentials: 'include',
          signal: AbortSignal.timeout(45 * 60 * 1000)
        }
      );
      if (!downloadResponse.ok) {
        const downloadError = await downloadResponse.json().catch(() => ({}));
        throw new Error(downloadError.error || `Rendered Video Download မအောင်မြင်ပါ။ HTTP ${downloadResponse.status}`);
      }

      const expectedType = settings.format === 'mp4' ? 'video/mp4' : 'video/webm';
      if (!(downloadResponse.headers.get('content-type') || '').includes(expectedType)) {
        throw new Error('Backend မှ မှန်ကန်သော Video ဖိုင် မရရှိပါ။');
      }
      const blob = await downloadResponse.blob();
      if (!blob.size) throw new Error('ထုတ်ပေးလာသော Video ဖိုင်မှာ ဗလာဖြစ်နေပါတယ်။');
      if (Number.isFinite(Number(exportData.bytes)) && Number(exportData.bytes) > 0 && blob.size !== Number(exportData.bytes)) {
        throw new Error('Download လုပ်လာသော Video ဖိုင် အပြည့်အစုံ မရရှိပါ။ ပြန် Download လုပ်ပါ။');
      }
      const nextUrl = URL.createObjectURL(blob);
      setExportDownloadUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
      setExportDownloadName(String(exportData.fileName || `recapforge-${settings.duration}min.${settings.format}`));
      setExportNotice(`Video ${settings.duration} မိနစ် Export ပြီးပါပြီ။ ${settings.includeSubtitles ? 'Subtitle များကို Burn-in လုပ်ထားပါတယ်။ ' : ''}${settings.includeVoice ? 'TTS အသံကို မူရင်းအသံနဲ့ ပေါင်းစပ်ထားပါတယ်။ ' : 'မူရင်း Video အသံကို ထိန်းထားပါတယ်။ '}${settings.includeMusic ? 'ရွေးထားသော Background Music ကိုလည်း ထည့်ထားပါတယ်။' : ''}`);
    } catch (error) {
      setExportNotice(error instanceof Error ? error.message : 'Video Export မအောင်မြင်ပါ။');
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    return () => {
      if (exportDownloadUrl) URL.revokeObjectURL(exportDownloadUrl);
    };
  }, [exportDownloadUrl]);

  async function generateVoice(settings: {
    voice: string;
    rate: number;
    pitch: number;
    volume: number;
    text: string;
  }) {
    setVoiceGenerating(true);
    setVoiceProgress(2);
    setVoiceAudioBlob(null);
    setVoiceNotice('Scene တစ်ခုချင်းစီအလိုက် Voice Over ထုတ်ပြီး Subtitle Timing နဲ့ တစ်ပြိုင်တည်းညှိနေပါတယ်။');
    setVoiceAudioUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return '';
    });
    try {
      const normalizedText = (value: string) => value.replace(/\s+/g, ' ').trim();
      const orderedScenes = [...importedBurmeseScenes]
        .filter((scene) => scene.text.trim() && Number.isFinite(scene.start) && scene.start >= 0)
        .sort((left, right) => left.start - right.start);
      const scenesText = normalizedText(orderedScenes.map((scene) => scene.text).join('\n'));
      const hookText = scriptWorkflowStatus.hookText.trim();
      const completeScriptText = normalizedText([hookText, ...orderedScenes.map((scene) => scene.text)].filter(Boolean).join('\n'));
      const canAlignScenes = orderedScenes.length > 0 &&
        (scenesText === normalizedText(settings.text) || completeScriptText === normalizedText(settings.text));
      let audioBlob: Blob;
      let fileName: string;
      let alignedCueCount = 0;

      if (canAlignScenes) {
        const audioContext = new AudioContext();
        try {
          const clips: SceneVoiceClip[] = [];
          if (hookText && completeScriptText === normalizedText(settings.text)) {
            const hookResponse = await fetch(`${apiUrl}/api/voice/generate`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...settings, text: hookText })
            });
            if (!hookResponse.ok) {
              const data = await hookResponse.json().catch(() => ({}));
              throw new Error(`Opening Hook အသံထုတ်မရပါ: ${data.error || hookResponse.statusText}`);
            }
            const hookAudio = await hookResponse.arrayBuffer();
            const hookBuffer = await audioContext.decodeAudioData(hookAudio.slice(0));
            clips.push({ id: 'opening-hook', start: 0, text: hookText, buffer: hookBuffer });
          }
          for (let index = 0; index < orderedScenes.length; index += 1) {
            const scene = orderedScenes[index];
            const response = await fetch(`${apiUrl}/api/voice/generate`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...settings, text: scene.text })
            });
            if (!response.ok) {
              const data = await response.json().catch(() => ({}));
              throw new Error(`Scene ${scene.id} အသံထုတ်မရပါ: ${data.error || response.statusText}`);
            }
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('audio/mpeg')) throw new Error(`Scene ${scene.id} အတွက် MP3 မရရှိပါ။`);
            const encoded = await response.arrayBuffer();
            const decoded = await audioContext.decodeAudioData(encoded.slice(0));
            clips.push({ id: scene.id, start: scene.start, text: scene.text, buffer: decoded });
            setVoiceProgress(Math.min(88, Math.round(((index + 1) / orderedScenes.length) * 85)));
            setVoiceNotice(`Scene ${index + 1}/${orderedScenes.length} Voice ထုတ်ပြီး Timing ညှိနေပါတယ်။`);
          }
          const timeline = await composeSceneVoiceTimeline(clips);
          audioBlob = timeline.blob;
          alignedCueCount = timeline.cues.length;
          setSubtitleCues(timeline.cues);
          setVoiceAudioName('recapforge-scene-aligned-voice.wav');
        } finally {
          await audioContext.close();
        }
        fileName = 'recapforge-scene-aligned-voice.wav';
      } else {
        const response = await fetch(`${apiUrl}/api/voice/generate`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings)
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || 'အသံဖိုင် ထုတ်မရပါ။');
        }
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('audio/mpeg')) throw new Error('Backend မှ MP3 အသံဖိုင် မရရှိပါ။');
        audioBlob = await response.blob();
        const disposition = response.headers.get('content-disposition') || '';
        fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1] || 'recapforge-voice.mp3';
      }

      if (!audioBlob.size) throw new Error('ထုတ်ပေးလာသော Voice ဖိုင်မှာ ဗလာဖြစ်နေပါတယ်။');
      setVoiceProgress(100);
      setVoiceAudioBlob(audioBlob);
      setVoiceAudioName(fileName);
      if (activeVideoProject?.id) {
        void saveVoiceAsset(activeVideoProject.id, audioBlob, fileName)
          .catch((storageError) => console.warn('Voice Audio browser save failed:', storageError));
      }
      const nextUrl = URL.createObjectURL(audioBlob);
      setVoiceAudioUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
      setVoiceNotice(alignedCueCount
        ? `Scene ${alignedCueCount} ခုရဲ့ Voice Over နဲ့ Subtitle Timing ကို တစ်ပြိုင်တည်းညှိပြီး WAV အသံဖိုင် ထုတ်ပြီးပါပြီ။`
        : 'အသံဖိုင် ရရှိပါပြီ။ Scene အလိုက် အတိအကျညှိရန် Script စာသားကို Scene ID ပါတဲ့ Scene စာရင်းနဲ့ တူညီအောင်ထားပါ။');
    } catch (error) {
      setVoiceNotice(error instanceof Error ? error.message : 'TTS အသံထုတ်မရပါ။');
    } finally {
      setVoiceGenerating(false);
    }
  }

  useEffect(() => {
    return () => {
      if (voiceAudioUrl) URL.revokeObjectURL(voiceAudioUrl);
    };
  }, [voiceAudioUrl]);

  async function restoreSavedVoiceAudio(projectId: string) {
    try {
      const saved = await loadVoiceAsset(projectId);
      if (!saved) {
        setVoiceAudioBlob(null);
        setVoiceAudioName('recapforge-voice.mp3');
        setVoiceAudioUrl((previous) => {
          if (previous) URL.revokeObjectURL(previous);
          return '';
        });
        return;
      }
      setVoiceAudioBlob(saved.blob);
      setVoiceAudioName(saved.fileName || 'recapforge-voice.mp3');
      const nextUrl = URL.createObjectURL(saved.blob);
      setVoiceAudioUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
      setVoiceNotice('ဒီ Project အတွက် သိမ်းထားတဲ့ Voice Over ကို ပြန်ဖွင့်ထားပါတယ်။');
    } catch (error) {
      console.warn('Saved project voice could not be restored:', error);
    }
  }

  async function refreshProjects() {
    try {
      const projectData = await projectService.getAll();
      setProjects(projectData);
    } catch (error) {
      console.error('Failed to load projects:', error);
      setProjects([]);
    }
  }

  useEffect(() => {
    void refreshProjects();
  }, [activePage]);

  const navigation = [
    {
      heading: 'WORKSPACE',
      items: [
        { name: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { name: 'Movie Library', label: 'Movie Library', icon: Film },
        { name: 'Project History', label: 'Project History', icon: History },
      ],
    },
    {
      heading: 'PRODUCTION WORKFLOW',
      items: [
        { name: 'My Projects', label: '1. Upload Video', icon: FolderOpen },
        { name: 'Script Studio', label: '2. Original Script · Auto Translation & Hook', icon: FileText },
        { name: 'Voice Studio', label: '3. Voice Over', icon: Mic2 },
        { name: 'Video Editor', label: '4. Video Editor', icon: Scissors },
        { name: 'Export Studio', label: '5. Final Export', icon: Download },
      ],
    },
  ];

  const filteredTools = tools.filter((tool) =>
    tool.title.toLowerCase().includes(search.toLowerCase())
  );

  const completedProjects = projects.filter(
    (project) => project.status === 'completed'
  ).length;

  const videosCreated = projects.filter(
    (project) => Boolean(project.videoName)
  ).length;

  const totalVideoMinutes = Math.floor(
    projects.reduce(
      (total, project) => total + (project.videoDuration || 0),
      0
    ) / 60
  );

  const recentProjects = projects.slice(0, 3);

  function changePage(page: string) {
    const hasVideo = Boolean(activeVideoProject?.id && importedVideo?.file);
    const hasBurmeseScript = importedBurmeseScenes.length > 0;
    const hasRecapScript = scriptWorkflowStatus.originalScriptReady && scriptWorkflowStatus.hookReady;

    let targetPage = page;
    let notice = '';

    if (page === 'Script Studio' && !hasVideo) {
      targetPage = 'My Projects';
      notice = 'အဆင့် ၁ ကို အရင်ပြီးအောင်လုပ်ပါ။ Project ဖွင့်ပြီး Video ကို Upload လုပ်ပါ။';
    } else if (page === 'Voice Studio' && (!hasVideo || !hasRecapScript || !hasBurmeseScript)) {
      targetPage = hasVideo ? 'Script Studio' : 'My Projects';
      notice = !hasVideo
        ? 'Voice Over မလုပ်မီ Video ကို Upload လုပ်ပါ။'
        : 'Voice Over မလုပ်မီ Script Studio မှ Original Script ထုတ်ယူပြီး Burmese Translation နှင့် Opening Hook အလိုအလျောက် ပြီးဆုံးသည်အထိ စောင့်ပါ။';
    } else if ((page === 'Video Editor' || page === 'Export Studio') && !hasVideo) {
      targetPage = 'My Projects';
      notice = 'Video Editor နဲ့ Export မလုပ်မီ Project ထဲမှာ Video ကို Upload လုပ်ပါ။';
    } else if ((page === 'Video Editor' || page === 'Export Studio') && (!hasRecapScript || !hasBurmeseScript)) {
      targetPage = 'Script Studio';
      notice = 'Video Editor မဝင်မီ Script Studio မှ Original Script နဲ့ Burmese Translation ကို အရင်ပြီးအောင်လုပ်ပါ။';
    } else if ((page === 'Video Editor' || page === 'Export Studio') && !voiceAudioBlob) {
      targetPage = 'Voice Studio';
      notice = 'Video Editor နဲ့ Final Export မလုပ်မီ Voice Over MP3 ကို အရင်ထုတ်ပါ။';
    }

    setWorkflowNotice(notice);
    setActivePage(targetPage);
    setSidebarOpen(false);
    setSearch('');
  }

  function openNewProject() {
    changePage('My Projects');
  }

  function getProjectStatus(status: string) {
    if (status === 'completed') return 'Completed';
    if (status === 'processing') return 'Processing';
    if (status === 'failed') return 'Failed';
    return 'Draft';
  }

  function getProjectColor(status: string) {
    if (status === 'completed') return 'green';
    if (status === 'processing') return 'blue';
    if (status === 'failed') return 'red';
    return 'purple';
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-icon">
            <Film size={23} />
          </div>
          <div className="brand-text">
            <strong>RecapForge</strong>
            <span>AI PRODUCTION STUDIO</span>
          </div>
          <button
            className="icon-button sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">R</div>
          <div>
            <strong>My Workspace</strong>
            <span>Free Workspace</span>
          </div>
          <ChevronRight size={16} />
        </div>

        <nav className="sidebar-nav">
          {navigation.map((group) => (
            <div className="nav-group" key={group.heading}>
              <p className="nav-heading">{group.heading}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.name}
                    className={`nav-item ${
                      activePage === item.name ? 'nav-active' : ''
                    }`}
                    onClick={() => changePage(item.name)}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button
            className={`nav-item ${
              activePage === 'Saved Projects' ? 'nav-active' : ''
            }`}
            onClick={() => changePage('Saved Projects')}
          >
            <Bookmark size={18} />
            <span>Saved Projects</span>
          </button>

          <button
            className={`nav-item ${
              activePage === 'Settings' ? 'nav-active' : ''
            }`}
            onClick={() => changePage('Settings')}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          <button
            className={`nav-item ${
              activePage === 'Help Center' ? 'nav-active' : ''
            }`}
            onClick={() => changePage('Help Center')}
          >
            <CircleHelp size={18} />
            <span>Help Center</span>
          </button>

          <div className="plan-card">
            <div className="plan-icon">
              <Crown size={17} />
            </div>
            <strong>Free Plan</strong>
            <p>Start creating your movie recaps.</p>
            <div className="plan-progress">
              <span />
            </div>
            <small>Free workspace</small>
          </div>

          <div className="user-profile">
            <div className="user-avatar">U</div>
            <div className="user-info">
              <strong>My Account</strong>
              <span>Free Member</span>
            </div>
            <MoreHorizontal size={20} />
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight size={15} />
              <strong>{activePage}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <label className="global-search">
              <Search size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tools..."
              />
              <kbd>/</kbd>
            </label>

            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => changePage('Notifications')}
            >
              <Bell size={19} />
              <i />
            </button>
            <button className="icon-button" type="button" onClick={onLogout} title="Logout" aria-label="Logout">Logout</button>
            <div className="top-avatar">U</div>
          </div>
        </header>

        <div className="page-content">
          {workflowNotice && (
            <p className="setting-note" role="status">{workflowNotice}</p>
          )}
          {activePage === 'Dashboard' && (
            <>
              <section className="welcome-section">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={14} />
                    🎬 RECAPFORGE AI PRODUCTION STUDIO
                  </div>
                  <h1>
                    <span>RECAPFORGE AI PRODUCTION STUDIO</span>
                  </h1>
                  <p>
                    Upload a movie, create a Burmese recap, generate voice-over, edit subtitles and export your finished video in one workspace.
                  </p>
                </div>
                <button className="primary-button" onClick={openNewProject}>
                  <Plus size={18} />
                  New Project
                </button>
              </section>

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon purple">
                    <FolderOpen size={20} />
                  </div>
                  <div>
                    <span>Total Projects</span>
                    <strong>{projects.length}</strong>
                    <small>Your saved projects</small>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon blue">
                    <Video size={20} />
                  </div>
                  <div>
                    <span>Videos Imported</span>
                    <strong>{videosCreated}</strong>
                    <small>Projects with video files</small>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon orange">
                    <Clock3 size={20} />
                  </div>
                  <div>
                    <span>Video Duration</span>
                    <strong>{totalVideoMinutes} min</strong>
                    <small>Total imported duration</small>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon green">
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <span>Completed</span>
                    <strong>{completedProjects}</strong>
                    <small>Completed projects</small>
                  </div>
                </div>
              </section>

              <section className="quick-start-section">
                <div className="section-heading">
                  <div>
                    <h2>Quick Start</h2>
                    <p>အဆင့်လိုက် လုပ်ဆောင်ပြီး Movie Recap တစ်ခုလုံးကို အပြီးသတ်ပါ။</p>
                  </div>
                  <span className="section-tag">5 STEPS</span>
                </div>

                <div className="tools-grid">
                  {filteredTools.map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        className="tool-card"
                        key={tool.title}
                        onClick={() => changePage(tool.page)}
                      >
                        <div className={`tool-icon ${tool.color}`}>
                          <Icon size={22} />
                        </div>
                        <div className="tool-card-content">
                          <span className="tool-category">
                            {tool.category}
                          </span>
                          <h3>{tool.title}</h3>
                          <p>{tool.description}</p>
                        </div>
                        <ChevronRight className="tool-arrow" size={18} />
                      </button>
                    );
                  })}
                </div>

                {filteredTools.length === 0 && (
                  <p className="empty-message">
                    No matching tools found.
                  </p>
                )}
              </section>

              <section className="production-layout">
                <div className="panel project-panel">
                  <div className="section-heading">
                    <div>
                      <h2>Recent Projects</h2>
                      <p>Your latest production work.</p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => changePage('My Projects')}
                    >
                      View all <ChevronRight size={15} />
                    </button>
                  </div>

                  <div className="project-list">
                    {recentProjects.length === 0 ? (
                      <div className="empty-message">
                        <p>No projects yet.</p>
                        <button
                          className="text-button"
                          onClick={openNewProject}
                        >
                          Create your first project
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    ) : (
                      recentProjects.map((project) => {
                        const color = getProjectColor(project.status);
                        return (
                          <div className="project-row" key={project.id}>
                            <div className={`project-thumb ${color}`}>
                              <Film size={23} />
                            </div>
                            <div className="project-details">
                              <strong>{project.name}</strong>
                              <span>
                                {new Date(
                                  project.updatedAt
                                ).toLocaleDateString()}
                              </span>
                              <div className="project-progress">
                                <span
                                  style={{
                                    width:
                                      project.status === 'completed'
                                        ? '100%'
                                        : project.status === 'processing'
                                          ? '60%'
                                          : '10%',
                                  }}
                                />
                              </div>
                            </div>
                            <span className={`status status-${color}`}>
                              {getProjectStatus(project.status)}
                            </span>
                            <button
                              className="icon-button"
                              aria-label="Open projects"
                              onClick={() => changePage('My Projects')}
                            >
                              <MoreHorizontal size={19} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="panel style-panel">
                  <div className="section-heading">
                    <div>
                      <h2>Script Settings</h2>
                      <p>Choose your narration preferences.</p>
                    </div>
                    <SlidersHorizontal size={19} />
                  </div>

                  <label className="field-label">SCRIPT STYLE</label>
                  <button
                    className="select-field"
                    onClick={() => setShowStyles(!showStyles)}
                  >
                    <FileText size={17} />
                    <span>{selectedStyle}</span>
                    <ChevronRight size={16} />
                  </button>

                  {showStyles && (
                    <div className="style-options">
                      {styles.map((style) => (
                        <button
                          key={style}
                          className={
                            selectedStyle === style ? 'selected' : ''
                          }
                          onClick={() => {
                            setSelectedStyle(style);
                            setShowStyles(false);
                          }}
                        >
                          {style}
                          {selectedStyle === style && (
                            <CheckCircle2 size={15} />
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  <label className="field-label">VOICE TONE</label>
                  <div className="tone-options">
                    {['Natural', 'Deep', 'Sad', 'Angry'].map((tone) => (
                      <button
                        key={tone}
                        className={
                          selectedTone === tone ? 'tone-active' : ''
                        }
                        onClick={() => setSelectedTone(tone)}
                      >
                        {tone}
                      </button>
                    ))}
                  </div>
                  <p className="setting-note">
                    Script style and voice tone are separate settings.
                  </p>
                </div>
              </section>

              <section className="platform-section">
                <div className="section-heading">
                  <div>
                    <h2>Export Platforms</h2>
                    <p>
                      Prepare your content for different platforms.
                    </p>
                  </div>
                </div>
                <div className="platform-grid">
                  <div className="platform-card">
                    <Smartphone size={23} />
                    <div>
                      <strong>TikTok</strong>
                      <span>9:16 Vertical</span>
                    </div>
                  </div>
                  <div className="platform-card">
                    <Youtube size={23} />
                    <div>
                      <strong>YouTube</strong>
                      <span>16:9 Landscape</span>
                    </div>
                  </div>
                  <div className="platform-card">
                    <MonitorPlay size={23} />
                    <div>
                      <strong>YouTube Shorts</strong>
                      <span>9:16 Vertical</span>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {activePage === 'My Projects' && (
            <ProjectManager
              scriptStyle={selectedStyle}
              voiceTone={selectedTone}
              voiceSpeaker={selectedVoiceSpeaker}
              onVoiceSpeakerChange={(value) => {
                setSelectedVoiceSpeaker(value);
                try { localStorage.setItem('recapforge:selected-voice-speaker', value); } catch { /* ignore storage errors */ }
              }}
              onScriptStyleChange={(value) => {
                setSelectedStyle(value);
                try { localStorage.setItem('recapforge:selected-script-style', value); } catch { /* ignore storage errors */ }
              }}
              onVoiceToneChange={(value) => {
                setSelectedTone(value);
                try { localStorage.setItem('recapforge:selected-voice-tone', value); } catch { /* ignore storage errors */ }
              }}
              onBack={() => changePage('Dashboard')}
              onOpenProject={(project) => {
                const projectChanged = activeVideoProject?.id !== project.id;
                setActiveVideoProject(project);

                if (projectChanged) {
                  setImportedVideo(null);
                  setImportedBurmeseScenes([]);
                  setScriptWorkflowStatus({
                    originalScriptReady: false,
                    hookReady: false,
                    mainStoryReady: true,
                    hookText: '',
                    extracting: false,
                    generatingRecap: false,
                  });
                  setVoiceAudioBlob(null);
                  setVoiceAudioUrl('');
                  setVideoEffects(null);
                  setExportSettings(null);
                  setExportDownloadUrl('');
                  void restoreSavedVoiceAudio(project.id);
                }

                void refreshProjects();
              }}
              onVideoImported={(video, project) => {
                const projectChanged = activeVideoProject?.id !== project.id;
                setImportedVideo(video);
                setActiveVideoProject(project);
                setActivePage('Script Studio');
                if (projectChanged) {
                  setImportedBurmeseScenes([]);
                  setScriptWorkflowStatus({
                    originalScriptReady: false,
                    hookReady: false,
                    mainStoryReady: true,
                    hookText: '',
                    extracting: false,
                    generatingRecap: false,
                  });
                  setVoiceAudioBlob(null);
                  setVoiceAudioUrl('');
                  setVideoEffects(null);
                  setExportSettings(null);
                  setExportDownloadUrl('');
                  void restoreSavedVoiceAudio(project.id);
                }
              }}
            />
          )}

          {activePage === 'Scene Detector' && (
            <SceneDetector
              video={importedVideo}
              project={activeVideoProject}
            />
          )}

          {activePage === 'Script Studio' && (
            <ScriptStudio
              project={activeVideoProject}
              video={importedVideo}
              autoStartExtraction
              scriptStyle={selectedStyle}
              voiceTone={selectedTone}
              onImportedTranslationsChange={setImportedBurmeseScenes}
              onWorkflowStatusChange={setScriptWorkflowStatus}
            />
          )}

          {activePage === 'Voice Studio' && (
            <div className="space-y-3">
              <TTSVoicePanel
                apiUrl={apiUrl}
                initialText={importedVoiceText}
                voice={selectedVoiceSpeaker}
                onVoiceChange={(value) => {
                  setSelectedVoiceSpeaker(value);
                  try { localStorage.setItem('recapforge:selected-voice-speaker', value); } catch { /* ignore storage errors */ }
                }}
                isGenerating={voiceGenerating}
                progress={voiceProgress}
                onGenerate={generateVoice}
              />
              {voiceNotice && <p className="setting-note" role="status">{voiceNotice}</p>}
              {voiceAudioUrl && (
                <div className="panel space-y-3">
                  <audio controls preload="metadata" src={voiceAudioUrl} className="w-full">
                    သင့် Browser က MP3 အသံဖွင့်ခြင်းကို မထောက်ပံ့ပါ။
                  </audio>
                  <a className="primary-button inline-flex" href={voiceAudioUrl} download={voiceAudioName}>
                    <Download size={17} /> MP3 Download
                  </a>
                </div>
              )}
              <p className="setting-note">
                {importedBurmeseScenes.length
                  ? `Original ID နှင့် Timestamp ပါသော ဘာသာပြန်စာသား ${importedBurmeseScenes.length} ခုကို Voice Studio ထဲ ထည့်ထားပါတယ်။`
                  : 'Script Studio မှ ChatGPT Burmese JSON ကို Import လုပ်ပြီးမှ ဒီနေရာမှာ စာသားပေါ်လာပါမယ်။'}
                Thiha နှင့် Nilar ကို Microsoft Edge TTS၊ Gemini အသံ ၃၀ မျိုးကို GEMINI_API_KEY ချိတ်ဆက်ထားပါက Gemini 3.8 Flash TTS မှ ထုတ်ပေးပါတယ်။ Gemini အသုံးပြုမှုသည် API Key ၏ Free/Paid quota နှင့် account permission အပေါ် မူတည်ပါတယ်။
              </p>
            </div>
          )}

          {activePage === 'Subtitle Editor' && (
            <div className="space-y-3">
              <BurmeseSubtitleStudio
                videoSrc={importedVideo?.previewUrl}
                onSubtitlesChange={setSubtitleCues}
                onAppearanceChange={setSubtitleAppearance}
                initialSubtitles={importedSubtitleCues}
              />
              <p className="setting-note">
                လက်ရှိ Session တွင် Subtitle {subtitleCues.length} ခု ပြင်ဆင်ထားပါတယ်။ Export Studio မှ Include Subtitles ဖွင့်ပြီး MP4/WebM ထဲ Burn-in လုပ်နိုင်ပါတယ်။
              </p>
            </div>
          )}

          {activePage === 'Video Editor' && (
            <div className="space-y-4">
              <section className="panel space-y-3" id="video-editor-subtitles">
                <h2 className="text-lg font-semibold">Subtitle Editor</h2>
                <BurmeseSubtitleStudio
                  videoSrc={importedVideo?.previewUrl}
                  onSubtitlesChange={setSubtitleCues}
                  onAppearanceChange={setSubtitleAppearance}
                  initialSubtitles={importedSubtitleCues}
                />
              </section>
              <VideoEffectsPanel
                initialSettings={videoEffects || undefined}
                platformAspectRatio={exportPlatform === 'tiktok' || exportPlatform === 'shorts' ? '9:16' : '16:9'}
                videoSrc={importedVideo?.previewUrl}
                subtitleCues={subtitleCues}
                subtitleAppearance={subtitleAppearance}
                onGoToProjects={() => changePage('My Projects')}
                onGoToSubtitleEditor={() => document.getElementById('video-editor-subtitles')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                onSettingsChange={setVideoEffects}
                onLogoFileChange={setExportLogoFile}
              />
              <p className="setting-note">
                Blur၊ Logo၊ Watermark၊ Ratio၊ Zoom၊ Position၊ Rotation၊ Flip နဲ့ Subtitle အားလုံးကို ဒီ Video Editor Workspace တစ်ခုထဲမှာ ပြင်ဆင်နိုင်ပါတယ်။
              </p>
            </div>
          )}

          {activePage === 'Export Studio' && (
            <div className="space-y-3">
              <ExportStudioPanel
                isExporting={exporting}
                onMusicFileChange={setExportMusicFile}
                initialSettings={exportSettings || undefined}
                onSettingsChange={setExportSettings}
                onExport={(settings) => {
                  setExportSettings(settings);
                  void generateVideoExport(settings);
                }}
              />
              {exportNotice && <p className="setting-note" role="status">{exportNotice}</p>}
              {exportDownloadUrl && (
                <div className="panel">
                  <a className="primary-button inline-flex" href={exportDownloadUrl} download={exportDownloadName}>
                    <Download size={17} /> Rendered Video Download
                  </a>
                </div>
              )}
              {exportSettings && (
                <p className="setting-note">
                  ရွေးထားသော Export ကြာချိန် - {exportSettings.duration} မိနစ်။
                </p>
              )}
            </div>
          )}

          {activePage !== 'Dashboard' &&
            activePage !== 'My Projects' &&
            activePage !== 'Scene Detector' &&
            activePage !== 'Script Studio' &&
            activePage !== 'Voice Studio' &&
            activePage !== 'Subtitle Editor' &&
            activePage !== 'Video Editor' &&
            activePage !== 'Export Studio' && (
              <section className="page-placeholder panel">
                <div className="placeholder-icon">
                  <WandSparkles size={30} />
                </div>
                <h1>{activePage}</h1>
                <p>
                  This workspace section is ready for its production
                  module. Its dedicated workflow will be connected
                  in the next build stages.
                </p>
                <button
                  className="primary-button"
                  onClick={() => changePage('Dashboard')}
                >
                  <LayoutDashboard size={17} />
                  Back to Dashboard
                </button>
              </section>
            )}

          <footer className="app-footer">
            <span>RecapForge AI Studio</span>
            <span>Movie Recap Production Workspace</span>
            <span>Built for creators</span>
          </footer>
        </div>
      </main>
    </div>
  );
}




function App() {
  const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(API_URL + '/api/auth/session', {
      credentials: 'include',
      headers: { Accept: 'application/json' }
    })
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setConfigured(Boolean(data.configured));
        setAuthenticated(Boolean(data.authenticated));
      })
      .catch(() => {
        if (active) setError('Backend API ကို ဆက်သွယ်မရပါ။ VITE_API_URL ကို စစ်ပါ။');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => { active = false; };
  }, [API_URL]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(API_URL + '/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Login မအောင်မြင်ပါ။');
      setAuthenticated(true);
      setPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Login မအောင်မြင်ပါ။');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setError('');
    try {
      const response = await fetch(API_URL + '/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Logout မအောင်မြင်ပါ။');
      setAuthenticated(false);
    } catch {
      setError('Logout မအောင်မြင်ပါ။ Backend ကို ပြန်စစ်ပါ။');
    }
  }

  if (checking) {
    return <div className="auth-screen"><div className="auth-card">RecapForge ကို ဖွင့်နေပါတယ်...</div></div>;
  }

  if (!configured) {
    return <div className="auth-screen"><div className="auth-card">
      <h1>RecapForge Setup</h1>
      <p>Backend Environment Variables မှာ ADMIN_PASSWORD နဲ့ SESSION_SECRET ကို သတ်မှတ်ပြီး Server ကို Restart လုပ်ပါ။</p>
      {error && <p className="auth-error">{error}</p>}
    </div></div>;
  }

  if (!authenticated) {
    return <div className="auth-screen">
      <form className="auth-card" onSubmit={login}>
        <div className="auth-logo"><Film size={26} /></div>
        <h1>RecapForge</h1>
        <p>ကိုယ်ပိုင် AI Production Studio</p>
        <label htmlFor="recapforge-password">Password</label>
        <input id="recapforge-password" type="password" autoComplete="current-password"
          value={password} onChange={(event) => setPassword(event.target.value)}
          placeholder="သင့် Password ထည့်ပါ" required />
        {error && <p className="auth-error">{error}</p>}
        <button type="submit" disabled={busy || !password}>
          {busy ? 'ဝင်နေပါတယ်...' : 'ဝင်မည်'}
        </button>
      </form>
    </div>;
  }

  return <StudioApp onLogout={logout} apiUrl={API_URL} />;
}

export default App;
