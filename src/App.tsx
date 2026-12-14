
import { useEffect, useState } from 'react';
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
    description: 'Create scripts in 9 different narration styles.',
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

const styles = [
  'Direct Narration',
  'Storytelling',
  'Cinematic',
  'Suspense',
  'Emotional',
  'Action',
  'Comedy',
  'Professional Recap',
  'TikTok Viral Style',
];

function App() {
  const [activePage, setActivePage] = useState('Dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedStyle, setSelectedStyle] = useState('Direct Narration');
  const [selectedTone, setSelectedTone] = useState('Deep');
  const [showStyles, setShowStyles] = useState(false);
  const [projects, setProjects] = useState<RecapProject[]>([]);

  // Keep the imported video available when changing workspace pages.
  const [importedVideo, setImportedVideo] =
    useState<ImportedVideo | null>(null);

  const [activeVideoProject, setActiveVideoProject] =
    useState<RecapProject | null>(null);

  // App owns the preview URL and releases it when the video is replaced
  // or when the App is unmounted.
  useEffect(() => {
    return () => {
      if (importedVideo?.previewUrl) {
        URL.revokeObjectURL(importedVideo.previewUrl);
      }
    };
  }, [importedVideo]);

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

            <div className="top-avatar">U</div>
          </div>
        </header>

        <div className="page-content">
          {activePage === 'Dashboard' && (
            <>
              <section className="welcome-section">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={14} />
                    YOUR AI MOVIE PRODUCTION WORKSPACE
                  </div>

                  <h1>
                    Welcome to <span>RecapForge</span>
                  </h1>

                  <p>
                    Turn movies into professional recap videos with your AI
                    production studio.
                  </p>
                </div>

                <button
                  className="primary-button"
                  onClick={openNewProject}
                >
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

                        <ChevronRight
                          className="tool-arrow"
                          size={18}
                        />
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
                          <div
                            className="project-row"
                            key={project.id}
                          >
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
                              onClick={() =>
                                changePage('My Projects')
                              }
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

                  <label className="field-label">
                    SCRIPT STYLE
                  </label>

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

                  <label className="field-label">
                    VOICE TONE
                  </label>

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
          )}

          {activePage === 'Scene Detector' && (
            <section className="page-placeholder panel">
              <div className="placeholder-icon">
                <Clapperboard size={30} />
              </div>

              <h1>Scene Detector</h1>

              {importedVideo && activeVideoProject ? (
                <>
                  <p>
                    Selected project: {activeVideoProject.name}
                  </p>
                  <p>
                    Imported video: {importedVideo.name}
                  </p>
                  <p>
                    Duration:{' '}
                    {Math.floor(importedVideo.duration / 60)}:
                    {String(
                      Math.floor(importedVideo.duration % 60)
                    ).padStart(2, '0')}
                  </p>
                  <video
                    src={importedVideo.previewUrl}
                    controls
                    playsInline
                    style={{
                      width: '100%',
                      maxWidth: '720px',
                      borderRadius: '12px',
                      marginTop: '16px',
                    }}
                  />
                  <p>
                    Video is connected. Automatic scene detection
                    will be added in the next step.
                  </p>
                </>
              ) : (
                <p>
                  Please open My Projects and import a movie video
                  first. Then return to Scene Detector.
                </p>
              )}

              <button
                className="primary-button"
                onClick={() => changePage('My Projects')}
              >
                <FolderOpen size={17} />
                Open My Projects
              </button>
            </section>
          )}

          {activePage !== 'Dashboard' &&
            activePage !== 'My Projects' &&
            activePage !== 'Scene Detector' && (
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

export default App;
