
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderPlus,
  Film,
  Upload,
  Search,
  Pencil,
  Trash2,
  Play,
  Clock,
  HardDrive,
  X,
  Save,
  History,
  FileVideo,
  RefreshCw
} from 'lucide-react';

import type {
  RecapProject,
  ProjectHistoryItem
} from '../../types/project';

import { projectService } from '../../services/projectService';
import { deleteProjectVideo, loadProjectVideo, saveProjectVideo } from '../../services/projectAssetStore';
import { MYANMAR_VOICES } from '../voice/TTSVoicePanel';

import {
  importVideo,
  formatFileSize,
  formatDuration,
  type ImportedVideo
} from '../../services/videoService';

interface ProjectManagerProps {
  onBack?: () => void;
  onOpenProject?: (project: RecapProject) => void;
  onVideoImported?: (
    video: ImportedVideo,
    project: RecapProject
  ) => void;
  onProjectDeleted?: (projectId: string) => void;
  scriptStyle?: string;
  voiceTone?: string;
  voiceSpeaker?: string;
  onScriptStyleChange?: (value: string) => void;
  onVoiceToneChange?: (value: string) => void;
  onVoiceSpeakerChange?: (value: string) => void;
}

export default function ProjectManager({
  onBack,
  onOpenProject,
  onVideoImported,
  onProjectDeleted,
  scriptStyle = 'Direct Narration Style',
  voiceTone = 'Deep',
  voiceSpeaker = 'my-MM-ThihaNeural',
  onScriptStyleChange,
  onVoiceToneChange,
  onVoiceSpeakerChange
}: ProjectManagerProps) {
  const [projects, setProjects] = useState<RecapProject[]>([]);
  const [history, setHistory] = useState<ProjectHistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [projectName, setProjectName] = useState(() => {
    try {
      return window.localStorage.getItem('recapforge:default-project-name')
        || window.localStorage.getItem('recapforge:last-project-name')
        || '';
    } catch {
      return '';
    }
  });
  const [description, setDescription] = useState(() => {
    try {
      return window.localStorage.getItem('recapforge:default-project-description')
        || window.localStorage.getItem('recapforge:last-project-description')
        || '';
    } catch {
      return '';
    }
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [activeProject, setActiveProject] = useState<RecapProject | null>(null);
  const [video, setVideo] = useState<ImportedVideo | null>(null);
  const [loading, setLoading] = useState(false);
  const [videoImporting, setVideoImporting] = useState(false);
  const [videoImportProgress, setVideoImportProgress] = useState(0);
  const [videoImportStage, setVideoImportStage] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Project defaults are saved once and reused for every new project.
  // Editing a later project's fields does not silently change the saved defaults.

  const refreshData = useCallback(async () => {
    try {
      const [projectData, historyData] = await Promise.all([
        projectService.getAll(),
        projectService.getHistory()
      ]);

      setProjects(projectData);
      setHistory(historyData);

      setActiveProject((current) => {
        if (!current) return current;

        return projectData.find(
          (project) => project.id === current.id
        ) || current;
      });

      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Backend API မှ Data ရယူလို့မရပါ။'
      );
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadInitialData() {
      setLoading(true);

      try {
        await refreshData();
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadInitialData();

    return () => {
      mounted = false;
    };
  }, [refreshData]);

  useEffect(() => {
    return () => {
      // App.tsx က Preview URL ကို ပိုင်ဆိုင်ထားသောကြောင့်
      // ဒီ Component မှာ URL ကို revoke မလုပ်ပါ။
    };
  }, []);

  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(search.toLowerCase())
  );

  function openFilePicker() {
    if (loading) return;
    fileInputRef.current?.click();
  }

  async function createProject() {
    if (!projectName.trim()) {
      setError('Project နာမည်ထည့်ပေးပါ။');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Save the first project details as permanent defaults for future projects.
      // Existing defaults are never overwritten by later project-specific edits.
      try {
        if (!window.localStorage.getItem('recapforge:default-project-name')) {
          window.localStorage.setItem('recapforge:default-project-name', projectName.trim());
        }
        if (!window.localStorage.getItem('recapforge:default-project-description')) {
          window.localStorage.setItem('recapforge:default-project-description', description.trim());
        }
      } catch {
        // Project creation still works when browser storage is unavailable.
      }

      await projectService.create({
        name: projectName.trim(),
        description: description.trim()
      });

      // Keep the saved defaults in the form for the next project.
      setShowCreate(false);

      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Project ဖန်တီးလို့မရပါ။'
      );
    } finally {
      setLoading(false);
    }
  }

  function startEditing(project: RecapProject) {
    setEditingId(project.id);
    setEditName(project.name);
    setError('');
  }

  async function saveEdit(id: string) {
    if (!editName.trim()) {
      setError('Project နာမည်အလွတ်မဖြစ်ရပါ။');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await projectService.update(id, {
        name: editName.trim()
      });

      setEditingId(null);
      setEditName('');

      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Project ပြင်ဆင်မှု မအောင်မြင်ပါ။'
      );
    } finally {
      setLoading(false);
    }
  }

  async function deleteProject(project: RecapProject) {
    const confirmed = window.confirm(
      `"${project.name}" ကို ဖျက်မှာသေချာပါသလား။`
    );

    if (!confirmed) return;

    setLoading(true);
    setError('');

    try {
      await projectService.delete(project.id);
      void deleteProjectVideo(project.id).catch((storageError) => {
        console.warn('Saved project video cleanup failed:', storageError);
      });

      if (activeProject?.id === project.id) {
        setActiveProject(null);
        setVideo(null);
        onProjectDeleted?.(project.id);
      }

      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Project ဖျက်လို့မရပါ။'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleVideoSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setLoading(true);
    setVideoImporting(true);
    setVideoImportProgress(5);
    setVideoImportStage('ဖုန်းထဲက Video ဖိုင်ကို ဖတ်နေပါတယ်။');
    setError('');

    let imported: ImportedVideo | null = null;
    let localSaveWarning = '';
    let targetProject = activeProject;

    try {
      if (!targetProject) {
        const baseName = file.name.replace(/\\.[^.]+$/, '').trim() || 'Movie Recap';
        targetProject = await projectService.create({
          name: baseName.slice(0, 100),
          description: 'Automatically created from uploaded movie video.'
        });
        setActiveProject(targetProject);
        onOpenProject?.(targetProject);
      }
      imported = await importVideo(file, targetProject.id);
      try {
        await saveProjectVideo(targetProject.id, imported.file);
      } catch (storageError) {
        console.warn('Project video could not be saved in browser storage:', storageError);
        localSaveWarning = 'Video ကို Project ထဲမှာ ထည့်ပြီးပါပြီ။ ဖုန်း Browser Storage မှာ မသိမ်းနိုင်လို့ နောက်တစ်ကြိမ်ဖွင့်တဲ့အခါ Video ကို ပြန်ရွေးရနိုင်ပါတယ်။';
      }
      setVideoImportProgress(60);
      setVideoImportStage(imported.previewWasTranscoded
        ? 'Android Chrome အတွက် MP4 H.264 + AAC Preview ကို အလိုအလျောက်ပြောင်းပြီးပါပြီ။'
        : 'မူရင်း Video ကို Preview အတွက် အသင့်ပြင်ပြီးပါပြီ။');

      setVideoImportProgress(85);
      setVideoImportStage('Project ထဲမှာ Video အချက်အလက်ကို သိမ်းနေပါတယ်။');
      const updatedProject = await projectService.saveVideo(
        targetProject.id,
        {
          name: imported.name,
          size: imported.size,
          type: imported.type,
          duration: imported.duration
        }
      );

      setVideo(imported);
      setActiveProject(updatedProject);
      setVideoImportProgress(100);
      setVideoImportStage('Video ကို အောင်မြင်စွာ ထည့်သွင်းပြီးပါပြီ။');

      // App.tsx ဆီ Video နဲ့ Project ကို မျှဝေပေးမယ်။
      onVideoImported?.(imported, updatedProject);

      await refreshData();
      if (localSaveWarning) setError(localSaveWarning);
    } catch (err) {
      if (imported?.previewUrl) {
        URL.revokeObjectURL(imported.previewUrl);
      }

      setError(
        err instanceof Error
          ? err.message
          : 'Video Import မအောင်မြင်ပါ။'
      );
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        setVideoImporting(false);
        setVideoImportProgress(0);
        setVideoImportStage('');
      }, 900);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function openProject(project: RecapProject) {
    setActiveProject(project);
    setVideo(null);
    setError('');
    onOpenProject?.(project);
    setLoading(true);
    setVideoImporting(true);
    setVideoImportProgress(10);
    setVideoImportStage('ဒီ Project အတွက် သိမ်းထားတဲ့ Video ကို ပြန်ဖွင့်နေပါတယ်။');

    try {
      const savedFile = await loadProjectVideo(project.id);
      if (!savedFile) {
        setVideo(null);
        setError('ဒီ Browser မှာ သိမ်းထားတဲ့ Video ဖိုင် မတွေ့ပါ။ Project ထဲက Upload နေရာမှာ Video ကို ပြန်ရွေးပါ။');
        return;
      }

      setVideoImportProgress(35);
      setVideoImportStage('Video Preview ကို Android Chrome အတွက် ပြန်ပြင်နေပါတယ်။');
      const imported = await importVideo(savedFile, project.id);
      setVideo(imported);
      setVideoImportProgress(100);
      setVideoImportStage('Saved Video ကို အောင်မြင်စွာ ပြန်ဖွင့်ပြီးပါပြီ။');
      onVideoImported?.(imported, project);
    } catch (err) {
      setVideo(null);
      setError(err instanceof Error ? err.message : 'Saved Video ကို ပြန်ဖွင့်မရပါ။ Video ကို ပြန်ရွေးပါ။');
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        setVideoImporting(false);
        setVideoImportProgress(0);
        setVideoImportStage('');
      }, 900);
    }
  }

  function closeProject() {
    setActiveProject(null);
    setError('');

    // App.tsx ထဲက Imported Video ကို မဖျက်ပါ။
  }

  async function clearHistory() {
    if (!window.confirm('Project History အားလုံးကို ဖျက်မှာလား။')) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      await projectService.clearHistory();
      await refreshData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'History ဖျက်လို့မရပါ။'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="project-manager">
      <div className="pm-header">
        <div>
          {activeProject && onBack && (
            <button className="pm-back" onClick={onBack}>
              ← Back to Dashboard
            </button>
          )}

          <div className="pm-heading">
            <div className="pm-heading-icon">
              <Film size={25} />
            </div>

            <div>
              <h1>{activeProject ? activeProject.name : 'Upload Video'}</h1>
              <p>{activeProject ? 'Movie recap production workspace' : 'Video တစ်ခုရွေးပြီး RecapForge ကို စတင်လိုက်ပါ။'}</p>
            </div>
          </div>
        </div>

        <span className="pm-upload-only-label">Upload video to start</span>
      </div>

      {error && (
        <div className="pm-error">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}


      <section className="pm-editor-panel" aria-label="Workflow preferences">
        <div className="pm-editor-header">
          <div>
            <h2>One Click မစခင် ရွေးချယ်ရန်</h2>
            <p>Video တင်ပြီးနောက် One Click မနှိပ်ခင် Script Style၊ Voice Over Speaker နဲ့ Tone ကို သီးခြားရွေးထားနိုင်ပါတယ်။</p>
          </div>
        </div>
        <div className="pm-workflow-preferences" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <label style={{ display: 'grid', gap: 8, fontWeight: 600 }}>
            Script Style
            <select value={scriptStyle} onChange={(event) => onScriptStyleChange?.(event.target.value)} style={{ width: '100%', minHeight: 44, borderRadius: 10, padding: '8px 12px', background: 'var(--panel, #151923)', color: 'inherit', border: '1px solid var(--border, #394150)' }}>
              <option>Direct Narration Style</option>
              <option>Storytelling Style</option>
              <option>Action Style</option>
              <option>Emotional Style</option>
              <option>Mystery &amp; Suspense Style</option>
              <option>Comedy Style</option>
              <option>Epic Fantasy Style</option>
              <option>Revenge &amp; Dark Style</option>
              <option>Fast-Paced TikTok Style</option>
              <option>Movie Recap Style</option>
              <option>Story Recap Style</option>
            </select>
          </label>
          <label style={{ display: 'grid', gap: 8, fontWeight: 600 }}>
            Voice Over Speaker
            <select value={voiceSpeaker} onChange={(event) => onVoiceSpeakerChange?.(event.target.value)} style={{ width: '100%', minHeight: 44, borderRadius: 10, padding: '8px 12px', background: 'var(--panel, #151923)', color: 'inherit', border: '1px solid var(--border, #394150)' }}>
              <optgroup label="Microsoft Edge TTS — မြန်မာအသံ">
                {MYANMAR_VOICES.filter((voice) => voice.providerKey === 'edge').map((voice) => (
                  <option key={voice.id} value={voice.id}>{voice.name} — {voice.character}</option>
                ))}
              </optgroup>
              <optgroup label="Gemini Flash TTS — အသံ ၃၀ မျိုး">
                {MYANMAR_VOICES.filter((voice) => voice.providerKey === 'gemini').map((voice) => (
                  <option key={voice.id} value={voice.id}>{voice.name} — {voice.character} · {voice.gender}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <label style={{ display: 'grid', gap: 8, fontWeight: 600 }}>
            Voice Over Tone
            <select value={voiceTone} onChange={(event) => onVoiceToneChange?.(event.target.value)} style={{ width: '100%', minHeight: 44, borderRadius: 10, padding: '8px 12px', background: 'var(--panel, #151923)', color: 'inherit', border: '1px solid var(--border, #394150)' }}>
              <option>Natural</option>
              <option>Deep</option>
              <option>Sad</option>
              <option>Angry</option>
            </select>
          </label>
        </div>
        <p className="setting-note" style={{ marginTop: 12 }}>ရွေးထားတဲ့ Speaker ကို Voice Over မှာ အသုံးပြုပါမယ်။ Script Style နဲ့ Tone က သီးခြားဆက်တင်တွေပါ။</p>
      </section>

      {activeProject && (
        <>
      <div className="pm-stats">
        <div className="pm-stat-card">
          <FolderPlus size={21} />
          <div>
            <strong>{projects.length}</strong>
            <span>Total Projects</span>
          </div>
        </div>

        <div className="pm-stat-card">
          <Film size={21} />
          <div>
            <strong>
              {projects.filter((p) => p.videoName).length}
            </strong>
            <span>Videos Imported</span>
          </div>
        </div>

        <div className="pm-stat-card">
          <RefreshCw size={21} />
          <div>
            <strong>
              {projects.filter((p) => p.status === 'processing').length}
            </strong>
            <span>Processing</span>
          </div>
        </div>
      </div>

      <div className="pm-toolbar">
        <div className="pm-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your projects..."
          />

          {search && (
            <button onClick={() => setSearch('')}>
              <X size={16} />
            </button>
          )}
        </div>

        <button
          className="pm-refresh"
          onClick={() => {
            setLoading(true);
            void refreshData().finally(() => setLoading(false));
          }}
          title="Refresh projects"
          disabled={loading}
        >
          <RefreshCw size={17} />
        </button>
      </div>

        </>
      )}

      {showCreate && (
        <div className="pm-modal-overlay">
          <div className="pm-modal">
            <div className="pm-modal-header">
              <h2>Create New Project</h2>
              <button onClick={() => setShowCreate(false)}>
                <X size={20} />
              </button>
            </div>

            <label>Project Name</label>
            <input
              autoFocus
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="Enter movie recap project name"
            />

            <label>Description</label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Write a short project description..."
              rows={3}
            />

            <div className="pm-modal-actions">
              <button
                className="pm-secondary-button"
                onClick={() => setShowCreate(false)}
                disabled={loading}
              >
                Cancel
              </button>

              <button
                className="pm-primary-button"
                onClick={() => void createProject()}
                disabled={loading}
              >
                <Save size={17} />
                {loading ? 'Creating...' : 'Create Project'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeProject ? (
        <section className="pm-editor-panel">
          <div className="pm-editor-header">
            <div>
              <button className="pm-back" onClick={closeProject}>
                ← All Projects
              </button>

              <h2>{activeProject.name}</h2>
              <p>{activeProject.description || 'Movie recap project'}</p>
            </div>

            <button
              className="pm-secondary-button"
              onClick={openFilePicker}
              disabled={loading}
            >
              <Upload size={17} />
              {loading ? 'Importing...' : 'Import Video'}
            </button>
          </div>

          {videoImporting && (
            <div className="pm-video-import-progress" role="status" aria-live="polite">
              <div className="pm-video-import-progress-heading">
                <strong>Video ထည့်သွင်းနေပါတယ်</strong>
                <span>{videoImportProgress}%</span>
              </div>
              <div
                className="pm-video-import-progress-track"
                role="progressbar"
                aria-label="Video import progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={videoImportProgress}
              >
                <span style={{ width: `${videoImportProgress}%` }} />
              </div>
              <p>{videoImportStage}</p>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.webm,.mov,.mkv,video/mp4,video/webm,video/quicktime,video/x-matroska"
            style={{ display: 'none' }}
            onChange={handleVideoSelect}
          />

          {video ? (
            <div className="pm-video-preview">
              <video
                src={video.previewUrl}
                controls
                playsInline
                preload="metadata"
              />

              <div className="pm-video-info">
                <div>
                  <FileVideo size={20} />
                  <strong>{video.name}</strong>
                </div>

                <span>
                  <HardDrive size={15} />
                  {formatFileSize(video.size)}
                </span>

                <span>
                  <Clock size={15} />
                  {formatDuration(video.duration)}
                </span>
              </div>
            </div>
          ) : activeProject.videoName ? (
            <div
              className="pm-upload-box pm-upload-dropzone"
              role="button"
              tabIndex={loading ? -1 : 0}
              aria-label="Select the saved video again"
              aria-disabled={loading}
              onClick={openFilePicker}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openFilePicker();
                }
              }}
            >
              <FileVideo size={36} />
              <h3>{activeProject.videoName}</h3>
              <p>သိမ်းထားသော Video ကို Preview ကြည့်ရန် ထပ်ရွေးပါ</p>
              <span className="pm-upload-select-label">
                {loading ? 'Please Wait...' : 'Select Video Again'}
              </span>
            </div>
          ) : (
            <div
              className="pm-upload-box pm-upload-dropzone"
              role="button"
              tabIndex={loading ? -1 : 0}
              aria-label="Select or drop a movie video"
              aria-disabled={loading}
              onClick={openFilePicker}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  openFilePicker();
                }
              }}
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
                const file = event.dataTransfer.files?.[0];
                if (!file || loading) return;
                const transfer = new DataTransfer();
                transfer.items.add(file);
                if (fileInputRef.current) {
                  fileInputRef.current.files = transfer.files;
                  void handleVideoSelect({
                    target: fileInputRef.current,
                    currentTarget: fileInputRef.current
                  } as React.ChangeEvent<HTMLInputElement>);
                }
              }}
            >
              <span className="pm-upload-plus" aria-hidden="true">
                <Upload size={25} strokeWidth={2.2} />
              </span>
              <h3>Choose Movie Video</h3>
              <p>ဒီဘောင်ကိုနှိပ်ပါ၊ သို့မဟုတ် Video ဖိုင်ကို ဒီနေရာသို့ ဆွဲထည့်ပါ</p>
              <span className="pm-upload-formats">MP4 · MOV · MKV · WebM</span>
              <span className="pm-upload-select-label">
                {loading ? 'Please Wait...' : 'Select Video'}
              </span>
            </div>
          )}
        </section>
      ) : (
        <section className="pm-editor-panel pm-first-upload-panel">
          <div className="pm-editor-header">
            <div>
              <h2>Upload Movie Video</h2>
              <p>Video တစ်ခုရွေးလိုက်ရုံနဲ့ Project ကို အလိုအလျောက်ဖန်တီးပြီး Workflow စတင်ပါမယ်။</p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.webm,.mov,.mkv,video/mp4,video/webm,video/quicktime,video/x-matroska"
            style={{ display: 'none' }}
            onChange={handleVideoSelect}
          />
          <div
            className="pm-upload-box pm-upload-dropzone"
            role="button"
            tabIndex={loading ? -1 : 0}
            aria-label="Upload movie video"
            aria-disabled={loading}
            onClick={openFilePicker}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openFilePicker();
              }
            }}
          >
            <span className="pm-upload-plus"><Upload size={25} strokeWidth={2.2} /></span>
            <h3>{loading ? 'Video ကို ပြင်ဆင်နေပါတယ်...' : 'Choose Movie Video'}</h3>
            <p>Video ဖိုင်ကို ရွေးပါ။ Project နာမည်နဲ့ Workflow ကို အလိုအလျောက် စီစဉ်ပေးပါမယ်။</p>
            <span className="pm-upload-formats">MP4 · MOV · MKV · WebM</span>
            <span className="pm-upload-select-label">{loading ? 'Please Wait...' : 'Select Video'}</span>
          </div>
          {videoImporting && (
            <div className="pm-video-import-progress" role="status" aria-live="polite">
              <div className="pm-video-import-progress-heading">
                <strong>{videoImportStage}</strong>
                <span>{videoImportProgress}%</span>
              </div>
              <div className="pm-video-import-progress-track">
                <span style={{ width: `${videoImportProgress}%` }} />
              </div>
            </div>
          )}
        </section>
      )}

      {activeProject && <section className="pm-history-section">
        <div className="pm-section-title">
          <div className="pm-history-title">
            <History size={19} />
            <h2>Recent Activity</h2>
          </div>

          {history.length > 0 && (
            <button
              className="pm-clear-history"
              onClick={() => void clearHistory()}
              disabled={loading}
            >
              Clear History
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="pm-history-empty">
            Your project activity will appear here.
          </p>
        ) : (
          <div className="pm-history-list">
            {history.slice(0, 10).map((item) => (
              <div className="pm-history-item" key={item.id}>
                <div className="pm-history-icon">
                  <History size={16} />
                </div>

                <div>
                  <strong>{item.action}</strong>
                  <span>{item.projectName}</span>
                </div>

                <time>
                  {new Date(item.createdAt).toLocaleString()}
                </time>
              </div>
            ))}
          </div>
        )}
      </section>}
    </div>
  );
}
