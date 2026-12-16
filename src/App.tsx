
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
    title: 'AI Story Generator',
    description: 'Analyze movies and generate recap scripts.',
    icon: WandSparkles,
    color: 'purple',
    category: 'AI',
    page: 'Story Generator',
  },
  {
    title: 'Burmese Translator',
    description: 'Translate movie scripts into natural Myanmar.',
    icon: Languages,
    color: 'blue',
    category: 'AI',
    page: 'Burmese Translator',
  },
  {
    title: 'Script Studio',
    description: 'Create scripts in 11 different narration styles.',
    icon: FileText,
    color: 'pink',
    category: 'AI',
    page: 'Script Studio',
  },
  {
    title: 'Voice Studio',
    description: 'Generate narration with Myanmar AI voices.',
    icon: Mic2,
    color: 'orange',
    category: 'Audio',
    page: 'Voice Studio',
  },
  {
    title: 'Subtitle Editor',
    description: 'Create and synchronize SRT subtitles.',
    icon: Subtitles,
    color: 'green',
    category: 'Editing',
    page: 'Subtitle Editor',
  },
  {
    title: 'Video Editor',
    description: 'Edit, crop, zoom and arrange your videos.',
    icon: Scissors,
    color: 'cyan',
    category: 'Editing',
    page: 'Video Editor',
  },
  {
    title: 'Scene Detector',
    description: 'Detect scenes and organize movie clips.',
    icon: Clapperboard,
    color: 'red',
    category: 'Video',
    page: 'Scene Detector',
  },
  {
    title: 'Export Studio',
    description: 'Prepare videos for TikTok and YouTube.',
    icon: Download,
    color: 'yellow',
    category: 'Video',
    page: 'Export Studio',
  },
];

async function getApiError(response: Response, fallback: string): Promise<string> {
  const raw = await response.text().catch(() => '');
  if (raw) {
    try {
      const data = JSON.parse(raw) as { error?: unknown; message?: unknown };
      if (typeof data.error === 'string' && data.error.trim()) return data.error;
      if (typeof data.message === 'string' && data.message.trim()) return data.message;
    } catch {
      // Ignore non-JSON proxy/server error pages and show a concise status instead.
    }
  }

  if (response.status === 401) return 'Login သက်တမ်းကုန်သွားပါပြီ။ ပြန်ဝင်ပြီး Export လုပ်ပါ။';
  if (response.status === 413) return 'Video Upload အရွယ်အစားသည် Hosting Server သို့မဟုတ် Proxy ကန့်သတ်ချက်ထက် ကျော်နေပါတယ်။';
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return `Backend ဆက်သွယ်မှု မအောင်မြင်ပါ။ ${fallback} (HTTP ${response.status})`;
  }
  return `${fallback} (HTTP ${response.status})`;
}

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

function StudioApp({ onLogout, apiUrl }: { onLogout: () => void; apiUrl: string }) {
  const [activePage, setActivePage] = useState('Dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('Direct Narration Style');
  const [selectedTone, setSelectedTone] = useState('Deep');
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
  const [voiceNotice, setVoiceNotice] = useState('');
  const [voiceGenerating, setVoiceGenerating] = useState(false);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState('');
  const [voiceAudioBlob, setVoiceAudioBlob] = useState<Blob | null>(null);
  const [voiceAudioName, setVoiceAudioName] = useState('recapforge-voice.mp3');
  const [exportMusicFile, setExportMusicFile] = useState<File | null>(null);
  const [exportLogoFile, setExportLogoFile] = useState<File | null>(null);
  const importedSubtitleCues = useMemo(
    () => importedBurmeseScenes.map((scene) => ({ ...scene })),
    [importedBurmeseScenes]
  );
  const importedVoiceText = useMemo(
    () => [...importedBurmeseScenes]
      .sort((a, b) => a.start - b.start)
      .map((scene) => scene.text)
      .join('\n'),
    [importedBurmeseScenes]
  );
  const [videoEffects, setVideoEffects] =
    useState<VideoEffectsSettings | null>(null);
  const [exportSettings, setExportSettings] =
    useState<ExportSettings | null>(null);
  const [exportNotice, setExportNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportDownloadUrl, setExportDownloadUrl] = useState('');
  const [exportDownloadName, setExportDownloadName] = useState('recapforge-export.mp4');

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
    setExportDownloadUrl('');
    setExportDownloadName('recapforge-export.mp4');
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
          throw new Error(await getApiError(logoResponse, 'Image Logo ပြင်ဆင်မရပါ။'));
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
          throw new Error(await getApiError(musicResponse, 'Background Music ပြင်ဆင်မရပါ။'));
        }
        const musicData = await musicResponse.json();
        musicToken = String(musicData.musicToken || '');
        if (!musicToken) throw new Error('Music Export Token မရရှိပါ။');
      }

      let voiceToken = '';
      if (settings.includeVoice) {
        if (!voiceAudioBlob?.size) {
          throw new Error('Include Voice ဖွင့်ထားပါတယ်။ Voice Studio မှာ Thiha၊ Nilar သို့မဟုတ် Giuseppe အသံကို အရင် Generate လုပ်ပါ။');
        }
        const voiceResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-voice`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'audio/mpeg' },
          body: voiceAudioBlob
        });
        if (!voiceResponse.ok) {
          throw new Error(await getApiError(voiceResponse, 'TTS အသံကို Export အတွက် ပြင်ဆင်မရပါ။'));
        }
        const voiceData = await voiceResponse.json();
        voiceToken = String(voiceData.voiceToken || '');
        if (!voiceToken) throw new Error('TTS Export Token မရရှိပါ။');
      }

      let subtitleToken = '';
      if (settings.includeSubtitles) {
        if (!subtitleCues.some((cue) => cue.text.trim() && cue.end > cue.start)) {
          throw new Error('Subtitle Burn-in ဖွင့်ထားပါတယ်။ Subtitle Editor မှာ စာသားနဲ့ Timing ပါတဲ့ Subtitle အရင်ထည့်ပါ။');
        }
        const subtitleResponse = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-subtitles`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cues: subtitleCues, appearance: subtitleAppearance })
        });
        if (!subtitleResponse.ok) {
          throw new Error(await getApiError(subtitleResponse, 'Subtitle ပြင်ဆင်မရပါ။'));
        }
        const subtitleData = await subtitleResponse.json();
        subtitleToken = String(subtitleData.subtitleToken || '');
        if (!subtitleToken) throw new Error('Subtitle Export Token မရရှိပါ။');
      }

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
        throw new Error(await getApiError(uploadInitResponse, 'Video Upload ပြင်ဆင်မရပါ။'));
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
        const chunkBody = importedVideo.file.slice(offset, chunkEnd);
        let chunkResponse: Response | undefined;
        let lastChunkError: unknown;

        // Retry transient mobile-network failures. The backend acknowledges an
        // exact duplicate chunk if the first response was lost after storage.
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await fetch(`${apiUrl}/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-upload/${uploadId}`, {
              method: 'PUT',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Range': `bytes ${offset}-${chunkEnd - 1}/${importedVideo.file.size}`
              },
              body: chunkBody,
              signal: AbortSignal.timeout(120000)
            });

            if (response.ok) {
              chunkResponse = response;
              break;
            }

            const responseError = await getApiError(response, 'Video Upload မအောင်မြင်ပါ။');
            if (![408, 429, 500, 502, 503, 504].includes(response.status)) {
              throw new Error(responseError);
            }
            lastChunkError = new Error(responseError);
          } catch (error) {
            if (error instanceof Error &&
                !['TimeoutError', 'AbortError'].includes(error.name) &&
                !/failed to fetch|networkerror|load failed|network request failed/i.test(error.message)) {
              throw error;
            }
            lastChunkError = error;
          }

          if (attempt < 2) {
            const waitMs = 1000 * (2 ** attempt);
            setExportNotice(`Internet ချိတ်ဆက်မှု ခဏပြတ်တောက်နေပါတယ်။ Video Upload ကို ပြန်ကြိုးစားနေပါတယ်။ (${attempt + 2}/3)`);
            await new Promise((resolve) => window.setTimeout(resolve, waitMs));
          }
        }

        if (!chunkResponse) {
          const detail = lastChunkError instanceof Error ? lastChunkError.message : '';
          throw new Error(detail
            ? `Video Upload မပြီးသေးပါ။ Internet ချိတ်ဆက်မှုကို စစ်ပြီး Export ကို ပြန်စပါ။ (${detail})`
            : 'Video Upload မအောင်မြင်ပါ။ Internet ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ကြိုးစားပါ။');
        }

        const chunkResult = await chunkResponse.json() as {
          success?: boolean;
          receivedBytes?: number;
          totalBytes?: number;
          complete?: boolean;
        };
        if (!chunkResult.success || Number(chunkResult.receivedBytes) !== chunkEnd ||
            Number(chunkResult.totalBytes) !== importedVideo.file.size) {
          throw new Error('Video Upload အပိုင်းတစ်ခု မပြည့်စုံပါ။ Export ကို ပြန်စပါ။');
        }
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
          ...(voiceToken ? { 'X-Voice-Token': voiceToken } : {}),          ...(musicToken ? { 'X-Music-Token': musicToken } : {}),
          ...(logoToken ? { 'X-Logo-Token': logoToken } : {})
        },
        body: JSON.stringify({ uploadId }),
        signal: AbortSignal.timeout(45 * 60 * 1000)
      });
      if (!response.ok) {
        throw new Error(await getApiError(response, 'Video Export မအောင်မြင်ပါ။'));
      }
      const responseType = response.headers.get('content-type') || '';
      if (!responseType.includes('application/json')) {
        throw new Error('Backend မှ Download အချက်အလက် မရရှိပါ။ ပြန် Export လုပ်ပါ။');
      }
      const exportResult = await response.json() as {
        success?: boolean;
        downloadUrl?: string;
        fileName?: string;
        bytes?: number;
      };
      const expectedDownloadPrefix = `/api/projects/${encodeURIComponent(activeVideoProject.id)}/export-download/`;
      const expectedContentType = settings.format === 'mp4' ? 'video/mp4' : 'video/webm';
      if (!exportResult.success ||
          typeof exportResult.downloadUrl !== 'string' ||
          !exportResult.downloadUrl.startsWith(expectedDownloadPrefix) ||
          !Number.isFinite(Number(exportResult.bytes)) ||
          Number(exportResult.bytes) <= 0) {
        throw new Error('Backend က Download ဖိုင်လင့်ခ် မှန်ကန်စွာ မပေးနိုင်ပါ။ ပြန် Export လုပ်ပါ။');
      }

      // downloadUrl is relative to the API, not the Cloudflare Pages frontend.
      // Resolve it against the backend origin so the browser streams from Render.
      const apiOrigin = new URL(apiUrl).origin;
      const resolvedDownloadUrl = new URL(exportResult.downloadUrl, `${apiOrigin}/`);
      if (resolvedDownloadUrl.origin !== apiOrigin ||
          !resolvedDownloadUrl.pathname.startsWith(expectedDownloadPrefix)) {
        throw new Error('Backend မှ မမှန်ကန်သော Download လင့်ခ် ရရှိပါတယ်။');
      }
      setExportDownloadUrl(resolvedDownloadUrl.toString());
      setExportDownloadName(
        typeof exportResult.fileName === 'string' && exportResult.fileName.trim()
          ? exportResult.fileName
          : `recapforge-${settings.duration}min.${settings.format}`
      );
      const fileSizeMb = (Number(exportResult.bytes) / (1024 * 1024)).toFixed(1);
      setExportNotice(`Video ${settings.duration} မိနစ် Render ပြီးပါပြီ။ ဖိုင်အရွယ်အစား ${fileSizeMb} MB ဖြစ်ပါတယ်။ အောက်က Download ခလုတ်ကိုနှိပ်ပြီး ဖိုင်ကို တိုက်ရိုက်သိမ်းနိုင်ပါပြီ။ ${settings.includeSubtitles ? 'Subtitle Burn-in ပါဝင်ပါတယ်။ ' : ''}${settings.includeVoice ? 'TTS အသံပါဝင်ပါတယ်။ ' : 'မူရင်း Video အသံကို ထိန်းထားပါတယ်။ '}${settings.includeMusic ? 'Background Music ပါဝင်ပါတယ်။' : ''}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Video Export မအောင်မြင်ပါ။';
      console.error('RecapForge video export failed:', error);
      setExportNotice(message);
    } finally {
      setExporting(false);
    }
  }

  async function generateVoice(settings: {
    voice: string;
    rate: number;
    pitch: number;
    volume: number;
    text: string;
  }) {
    setVoiceGenerating(true);
    setVoiceAudioBlob(null);
    setVoiceNotice('မြန်မာအသံ MP3 ထုတ်နေပါတယ်။ စာသားအရှည်ပေါ်မူတည်ပြီး အချိန်ယူနိုင်ပါတယ်။');
    setVoiceAudioUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return '';
    });
    try {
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
      if (!contentType.includes('audio/mpeg')) {
        throw new Error('Backend မှ MP3 အသံဖိုင် မရရှိပါ။');
      }
      const audioBlob = await response.blob();
      if (!audioBlob.size) throw new Error('ထုတ်ပေးလာသော MP3 ဖိုင်မှာ ဗလာဖြစ်နေပါတယ်။');
      setVoiceAudioBlob(audioBlob);
      const nextUrl = URL.createObjectURL(audioBlob);
      setVoiceAudioUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextUrl;
      });
      const disposition = response.headers.get('content-disposition') || '';
      const fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
      setVoiceAudioName(fileName || 'recapforge-voice.mp3');
      setVoiceNotice('မြန်မာအသံ MP3 ဖိုင် အောင်မြင်စွာ ရရှိပါပြီ။ အောက်မှာ နားထောင်နိုင်ပြီး Download လုပ်နိုင်ပါတယ်။');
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
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'My Projects', icon: FolderOpen },
        { name: 'Movie Library', icon: Film },
        { name: 'Project History', icon: History },
      ],
    },
    {
      heading: 'AI PRODUCTION',
      items: [
        { name: 'Story Generator', icon: WandSparkles },
        { name: 'Script Studio', icon: FileText },
        { name: 'Burmese Translator', icon: Languages },
        { name: 'Voice Studio', icon: Mic2 },
        { name: 'Subtitle Editor', icon: Subtitles },
      ],
    },
    {
      heading: 'VIDEO TOOLS',
      items: [
        { name: 'Scene Detector', icon: Clapperboard },
        { name: 'Video Editor', icon: Scissors },
        { name: 'Export Studio', icon: Download },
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
    setActivePage(page);
    setSidebarOpen(false);
    setSearch('');
    const sectionIds: Record<string, string> = {
      Dashboard: 'dashboard',
      'My Projects': 'my-projects',
      'Scene Detector': 'scene-detector',
      'Script Studio': 'script-studio',
      'Voice Studio': 'voice-studio',
      'Subtitle Editor': 'subtitle-editor',
      'Video Editor': 'video-editor',
      'Export Studio': 'export-studio'
    };
    const targetId = sectionIds[page];
    if (targetId) {
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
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
                    <span>{item.name}</span>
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
          {true && (
            <section id="dashboard" className="single-page-section dashboard-section">
            <>
              <section className="welcome-section">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={14} />
                    🎬 MYANMAR STORY RECAP AI
                  </div>
                  <h1>
                    <span>MYANMAR STORY RECAP AI</span>
                  </h1>
                  <p>
                    Movie Subtitle မှ မြန်မာ Story Recap သို့။ ဇာတ်ကားများကို မြန်မာ Recap အဖြစ် ဖန်တီးနိုင်တဲ့ ကိုယ်ပိုင် Studio။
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
                    <p>Choose a production tool to get started.</p>
                  </div>
                  <span className="section-tag">8 TOOLS</span>
                </div>

                <div className="tools-grid">
                  {filteredTools.map((tool) => {
                    const Icon = tool.icon;
                    return (                      <button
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
            </section>
          )}

          {true && (
            <section id="my-projects" className="single-page-section">
            <ProjectManager
              onBack={() => changePage('Dashboard')}
              onOpenProject={(project) => {
                setActiveVideoProject(project);

                if (activeVideoProject?.id !== project.id) {
                  setImportedVideo(null);
                }

                void refreshProjects();
              }}
              onVideoImported={(video, project) => {
                setImportedVideo(video);
                setActiveVideoProject(project);
              }}
            />
            </section>
          )}

          {true && (
            <section id="scene-detector" className="single-page-section">
            <SceneDetector
            <SceneDetector
              video={importedVideo}
              project={activeVideoProject}
            />
            </section>
          )}

          {true && (
            <section id="script-studio" className="single-page-section">
            <ScriptStudio
            <ScriptStudio
              project={activeVideoProject}
              video={importedVideo}
              scriptStyle={selectedStyle}
              voiceTone={selectedTone}
              onImportedTranslationsChange={setImportedBurmeseScenes}
            />
            </section>
          )}

          {true && (
            <section id="voice-studio" className="single-page-section">
            <div className="space-y-3">
            <div className="space-y-3">
              <TTSVoicePanel
                initialText={importedVoiceText}
                isGenerating={voiceGenerating}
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
                အသံထုတ်လုပ်မှုမှာ Microsoft Edge Read Aloud ကို အသုံးပြုပါတယ်။ ဝန်ဆောင်မှုရရှိနိုင်မှုနှင့် အခမဲ့အသုံးပြုခွင့်ကို အာမမခံနိုင်ပါ။
              </p>
            </div>
            </div>
            </section>
          )}

          {true && (
            <section id="subtitle-editor" className="single-page-section">
            <div className="space-y-3">
            <div className="space-y-3">
              <BurmeseSubtitleStudio
                onSubtitlesChange={setSubtitleCues}
                onAppearanceChange={setSubtitleAppearance}
                initialSubtitles={importedSubtitleCues}
              />
              <p className="setting-note">
                လက်ရှိ Session တွင် Subtitle {subtitleCues.length} ခု ပြင်ဆင်ထားပါတယ်။ Export Studio မှ Include Subtitles ဖွင့်ပြီး MP4/WebM ထဲ Burn-in လုပ်နိုင်ပါတယ်။
              </p>
            </div>
            </div>
            </section>
          )}

          {true && (
            <section id="video-editor" className="single-page-section">
            <div className="space-y-3">
            <div className="space-y-3">
              <VideoEffectsPanel onSettingsChange={setVideoEffects} onLogoFileChange={setExportLogoFile} />
              <p className="setting-note">
                {videoEffects
                  ? 'Brightness၊ Contrast၊ Saturation၊ Blur၊ Rotation၊ Flip၊ Zoom၊ Position X/Y၊ Text Watermark နှင့် Image Logo Overlay ကို Export တွင် အသုံးပြုပါမယ်။ Final aspect ratio ကို Export Studio ရှိ Platform Preset က သတ်မှတ်ပါတယ်။'
                  : 'Video Effect များကို ရွေးချယ်ပြီး Export လုပ်နိုင်ပါတယ်။ Final aspect ratio ကို Export Studio ရှိ Platform Preset က သတ်မှတ်ပါတယ်။'}
              </p>
            </div>
            </div>
            </section>
          )}

          {true && (
            <section id="export-studio" className="single-page-section">
            <div className="space-y-3">
            <div className="space-y-3">
              <ExportStudioPanel
                isExporting={exporting}
                onMusicFileChange={setExportMusicFile}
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
            </div>
            </section>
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
  // Always use the same-origin Cloudflare Pages /api proxy.
  const API_URL = '';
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
        if (active) setError('Backend API ကို ဆက်သွယ်မရပါ။ ခဏစောင့်ပြီး ပြန်စမ်းပါ။');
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