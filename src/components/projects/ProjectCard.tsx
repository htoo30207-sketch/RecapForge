
import {
  Film,
  Pencil,
  Trash2,
  Play,
  Clock,
  FileVideo
} from 'lucide-react';

import type { RecapProject } from '../../types/project';

interface ProjectCardProps {
  project: RecapProject;
  onOpen: (project: RecapProject) => void;
  onRename: (project: RecapProject) => void;
  onDelete: (project: RecapProject) => void;
}

export default function ProjectCard({
  project,
  onOpen,
  onRename,
  onDelete
}: ProjectCardProps) {
  return (
    <article className="pm-project-card">
      <div className="pm-project-cover">
        <Film size={38} />
        <span className={`pm-status ${project.status}`}>
          {project.status}
        </span>
      </div>

      <div className="pm-project-content">
        <div className="pm-project-title">
          <h3>{project.name}</h3>

          <div className="pm-card-actions">
            <button
              onClick={() => onRename(project)}
              title="Rename project"
            >
              <Pencil size={16} />
            </button>

            <button
              onClick={() => onDelete(project)}
              title="Delete project"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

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
          onClick={() => onOpen(project)}
        >
          <Play size={15} />
          Open Project
        </button>
      </div>
    </article>
  );
}
