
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

import {
  importVideo,
  formatFileSize,
  formatDuration,
  type ImportedVideo
} from '../../services/videoService';

interface ProjectManagerProps {
  onBack?: () => void;
  onOpenProject?: (project: RecapProject) => void;
}

export default function ProjectManager({
  onBack,
  onOpenProject
}: ProjectManagerProps) {
  const [projects, setProjects] = useState<RecapProject[]>([]);
  const [history, setHistory] = useState<ProjectHistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [activeProject, setActiveProject] = useState<RecapProject | null>(null);
  const [video, setVideo] = useState<ImportedVideo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Backend မှ Project နှင့် History ရယူရန်
  // activeProject dependency မထည့်ထားသောကြောင့် Refresh Loop မဖြစ်တော့ပါ။
  const refreshData = useCallback(async () => {
    try {
      const [projectData, historyData] = await Promise.all([
        projectService.getAll(),
        projectService.getHistory()
      ]);

      setProjects(projectData);
      setHistory(historyData);

      // လက်ရှိဖွင့်ထားသော Project ကို အချက်အလက်အသစ်ဖြင့် Update လုပ်ရန်
      setActiveProject((current) => {
        if (!current) return current;

        const updated = projectData.find(
          (project) => project.id === current.id
        );

        return updated || current;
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

  // စာမျက်နှာစဖွင့်ချိန်တွင် တစ်ကြိမ်သာ Data ရယူရန်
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

  // Video Preview URL ရှင်းလင်းရန်
  useEffect(() => {
    return () => {
      if (video?.previewUrl) {
        URL.revokeObjectURL(video.previewUrl);
      }
    };
  }, [video]);

  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(search.toLowerCase())
  );

  // File Picker ဖွင့်ရန်
  function openFilePicker() {
    if (loading) return;

    if (!activeProject) {
      setError('အရင်ဆုံး Project တစ်ခုကို ဖွင့်ပေးပါ။');
      return;
    }

    fileInputRef.current?.click();
  }

  // Project အသစ်ဖန်တီးရန်
  async function createProject() {
    if (!projectName.trim()) {
      setError('Project နာမည်ထည့်ပေးပါ။');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await projectService.create({
        name: projectName.trim(),
        description: description.trim()
      });

      setProjectName('');
      setDescription('');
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

  // Project အမည်ပြင်ရန်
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

  // Project ဖျက်ရန်
  async function deleteProject(project: RecapProject) {
    const confirmed = window.confirm(
      `"${project.name}" ကို ဖျက်မှာသေချာပါသလား။`
    );

    if (!confirmed) return;

    setLoading(true);
    setError('');

    try {
      await projectService.delete(project.id);

      if (activeProject?.id === project.id) {
        setActiveProject(null);
        setVideo(null);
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

  // Video Import လုပ်ရန်
  async function handleVideoSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file || !activeProject) return;

    setLoading(true);
    setError('');

    try {
      const imported = await importVideo(file);

      const updatedProject = await projectService.saveVideo(
        activeProject.id,
        {
          name: imported.name,
          size: imported.size,
          type: imported.type,
          duration: imported.duration
        }
      );

      setVideo(imported);
      setActiveProject(updatedProject);

      await refreshData();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Video Import မအောင်မြင်ပါ။'
      );
    } finally {
      setLoading(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function openProject(project: RecapProject) {
    setActiveProject(project);
    setVideo(null);
    setError('');

    onOpenProject?.(project);
  }

  function closeProject() {
    setActiveProject(null);
    setVideo(null);
    setError('');
  }

  // History အားလုံးဖျက်ရန်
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
          {onBack && (
            <button className="pm-back" onClick={onBack}>
              ← Back to Dashboard
            </button>
          )}

          <div className="pm-heading">
            <div className="pm-heading-icon">
              <Film size={25} />
            </div>

            <div>
              <h1>My Projects</h1>
              <p>Manage your movie recap production projects.</p>
            </div>
          </div>
        </div>

        <button
          className="pm-primary-button"
          onClick={() => {
            setShowCreate(true);
            setError('');
          }}
        >
          <FolderPlus size={18} />
          New Project
        </button>
      </div>

      {error && (
        <div className="pm-error">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <X size={16} />
          </button>
        </div>
      )}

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
            <div className="pm-upload-box">
              <FileVideo size={40} />
              <h3>{activeProject.videoName}</h3>

              <p>
                Previously imported video information is saved.
                Select the video again to preview it.
              </p>

              <button
                className="pm-primary-button"
                onClick={openFilePicker}
                disabled={loading}
              >
                <Upload size={17} />
                Select Video Again
              </button>
            </div>
          ) : (
            <div className="pm-upload-box">
              <Upload size={42} />
              <h3>Import Your Movie</h3>

              <p>
                Select MP4, WebM, MOV or MKV video from your device.
              </p>

              <button
                className="pm-primary-button"
                onClick={openFilePicker}
                disabled={loading}
              >
                <Upload size={17} />
                {loading ? 'Please Wait...' : 'Choose Video File'}
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="pm-project-section">
          <div className="pm-section-title">
            <h2>All Projects</h2>
            <span>{filteredProjects.length} projects</span>
          </div>

          {loading && projects.length === 0 ? (
            <div className="pm-empty">
              <RefreshCw size={35} />
              <h3>Loading Projects...</h3>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="pm-empty">
              <Film size={45} />

              <h3>
                {search ? 'No matching projects' : 'No Projects Yet'}
              </h3>

              <p>
                Create your first project and start making movie recaps.
              </p>

              {!search && (
                <button
                  className="pm-primary-button"
                  onClick={() => setShowCreate(true)}
                >
                  <FolderPlus size={17} />
                  Create Your First Project
                </button>
              )}
            </div>
          ) : (
            <div className="pm-project-grid">
              {filteredProjects.map((project) => (
                <article className="pm-project-card" key={project.id}>
                  <div className="pm-project-cover">
                    <Film size={38} />

                    <span className={`pm-status ${project.status}`}>
                      {project.status}
                    </span>
                  </div>

                  <div className="pm-project-content">
                    {editingId === project.id ? (
                      <div className="pm-edit-row">
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                        />

                        <button
                          onClick={() => void saveEdit(project.id)}
                          title="Save name"
                          disabled={loading}
                        >
                          <Save size={17} />
                        </button>

                        <button
                          onClick={() => setEditingId(null)}
                          title="Cancel"
                        >
                          <X size={17} />
                        </button>
                      </div>
                    ) : (
                      <div className="pm-project-title">
                        <h3>{project.name}</h3>

                        <div className="pm-card-actions">
                          <button
                            onClick={() => startEditing(project)}
                            title="Rename project"
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            onClick={() => void deleteProject(project)}
                            title="Delete project"
                            disabled={loading}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="pm-description">
                      {project.description || 'No description'}
                    </p>

                    <div className="pm-project-meta">
                      <span>
                        <Clock size={14} />
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </span>

                      <span>
                        <FileVideo size={14} />
                        {project.videoName ? 'Video added' : 'No video'}
                      </span>
                    </div>

                    <button
                      className="pm-open-button"
                      onClick={() => openProject(project)}
                    >
                      <Play size={15} />
                      Open Project
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="pm-history-section">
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
      </section>
    </div>
  );
}
