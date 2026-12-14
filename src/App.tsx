import {
  Film,
  LayoutDashboard,
  FolderOpen,
  Clapperboard,
  Languages,
  Mic2,
  Subtitles,
  Video,
  Download,
  Settings,
  Search,
  Bell,
  Plus,
  Sparkles,
  Clock3,
  Play,
  ChevronRight,
  WandSparkles,
} from 'lucide-react';

const menu = [
  { name: 'Dashboard', icon: LayoutDashboard },
  { name: 'My Projects', icon: FolderOpen },
  { name: 'Movie Library', icon: Film },
  { name: 'Script Generator', icon: Clapperboard },
  { name: 'Translation Studio', icon: Languages },
  { name: 'Voice Studio', icon: Mic2 },
  { name: 'Subtitle Studio', icon: Subtitles },
  { name: 'Video Editor', icon: Video },
  { name: 'Export Studio', icon: Download },
];

const tools = [
  {
    title: 'AI Script Generator',
    description: 'Create movie recap scripts in 9 different styles.',
    icon: Clapperboard,
    color: 'purple',
  },
  {
    title: 'Myanmar Translation',
    description: 'Translate movie scripts into natural Myanmar language.',
    icon: Languages,
    color: 'blue',
  },
  {
    title: 'Myanmar Voice Studio',
    description: 'Generate narration with available Myanmar voices.',
    icon: Mic2,
    color: 'green',
  },
  {
    title: 'Subtitle Editor',
    description: 'Create and edit SRT and TXT subtitles.',
    icon: Subtitles,
    color: 'orange',
  },
  {
    title: 'Video Editor',
    description: 'Prepare videos for TikTok and YouTube.',
    icon: Video,
    color: 'pink',
  },
  {
    title: 'Video Export',
    description: 'Prepare your finished recap for export.',
    icon: Download,
    color: 'cyan',
  },
];

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Film size={25} />
          </div>
          <div>
            <h2>RecapForge</h2>
            <span>AI PRODUCTION STUDIO</span>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="navigation">
          {menu.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.name}
                className={`nav-item ${index === 0 ? 'active' : ''}`}
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item">
            <Settings size={19} />
            <span>Settings</span>
          </button>
          <div className="plan-card">
            <Sparkles size={19} />
            <strong>Free Workspace</strong>
            <p>Build your movie recap projects.</p>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={15} /> Dashboard
          </div>
          <div className="top-actions">
            <button className="icon-button">
              <Search size={19} />
            </button>
            <button className="icon-button">
              <Bell size={19} />
            </button>
            <div className="avatar">R</div>
          </div>
        </header>

        <section className="welcome-section">
          <div>
            <div className="eyebrow">
              <Sparkles size={15} /> AI MOVIE PRODUCTION
            </div>
            <h1>Welcome to RecapForge</h1>
            <p>
              Your complete workspace for creating professional movie recaps.
            </p>
          </div>

          <button className="primary-button">
            <Plus size={19} /> New Project
          </button>
        </section>

        <section className="stats-grid">
          <div className="stat-card">
            <FolderOpen />
            <span>My Projects</span>
            <strong>0</strong>
            <small>Your saved projects</small>
          </div>
          <div className="stat-card">
            <Clapperboard />
            <span>Scripts Created</span>
            <strong>0</strong>
            <small>AI-generated scripts</small>
          </div>
          <div className="stat-card">
            <Clock3 />
            <span>Processing Time</span>
            <strong>0 min</strong>
            <small>Total production time</small>
          </div>
          <div className="stat-card">
            <Video />
            <span>Videos Exported</span>
            <strong>0</strong>
            <small>Completed exports</small>
          </div>
        </section>

        <section className="section-heading">
          <div>
            <h2>Production Tools</h2>
            <p>Everything you need to create movie recap videos.</p>
          </div>
          <button className="text-button">
            View all <ChevronRight size={16} />
          </button>
        </section>

        <section className="tools-grid">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button className="tool-card" key={tool.title}>
                <div className={`tool-icon ${tool.color}`}>
                  <Icon size={23} />
                </div>
                <h3>{tool.title}</h3>
                <p>{tool.description}</p>
                <span className="tool-link">
                  Open tool <ChevronRight size={15} />
                </span>
              </button>
            );
          })}
        </section>

        <section className="bottom-grid">
          <div className="recent-panel">
            <div className="panel-heading">
              <div>
                <h2>Recent Projects</h2>
                <p>Your latest movie recap projects.</p>
              </div>
              <FolderOpen size={20} />
            </div>
            <div className="empty-state">
              <div className="empty-icon">
                <Film size={30} />
              </div>
              <strong>No projects yet</strong>
              <p>Create your first movie recap project.</p>
              <button className="primary-button small">
                <Plus size={16} /> Create Project
              </button>
            </div>
          </div>

          <div className="quick-panel">
            <div className="panel-heading">
              <div>
                <h2>Quick Start</h2>
                <p>Start your production workflow.</p>
              </div>
              <WandSparkles size={20} />
            </div>
            <div className="quick-step">
              <span>01</span>
              <div>
                <strong>Import a Movie</strong>
                <p>Choose your source video.</p>
              </div>
              <Play size={16} />
            </div>
            <div className="quick-step">
              <span>02</span>
              <div>
                <strong>Generate a Script</strong>
                <p>Create your recap narration.</p>
              </div>
              <Play size={16} />
            </div>
            <div className="quick-step">
              <span>03</span>
              <div>
                <strong>Generate Voice</strong>
                <p>Prepare your narration audio.</p>
              </div>
              <Play size={16} />
            </div>
            <div className="quick-step">
              <span>04</span>
              <div>
                <strong>Export Your Video</strong>
                <p>Prepare your final video.</p>
              </div>
              <Play size={16} />
            </div>
          </div>
        </section>

        <footer className="footer">
          RecapForge © 2026 · AI Movie Recap Production Studio
        </footer>
      </main>
    </div>
  );
    }
