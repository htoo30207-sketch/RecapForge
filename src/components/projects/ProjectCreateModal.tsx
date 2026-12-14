
import { useState } from 'react';
import { X, Save, FolderPlus } from 'lucide-react';

interface ProjectCreateModalProps {
  onClose: () => void;
  onCreate: (name: string, description: string) => void;
}

export default function ProjectCreateModal({
  onClose,
  onCreate
}: ProjectCreateModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  function submit() {
    if (!name.trim()) {
      setError('Project နာမည်ထည့်ပေးပါ။');
      return;
    }

    onCreate(name.trim(), description.trim());
  }

  return (
    <div className="pm-modal-overlay">
      <div className="pm-modal">
        <div className="pm-modal-header">
          <div>
            <FolderPlus size={22} />
            <h2>Create New Project</h2>
          </div>

          <button onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <label htmlFor="project-name">Project Name</label>
        <input
          id="project-name"
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError('');
          }}
          placeholder="Enter movie recap project name"
        />

        <label htmlFor="project-description">Description</label>
        <textarea
          id="project-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Write a short project description..."
          rows={4}
        />

        {error && <p className="pm-error">{error}</p>}

        <div className="pm-modal-actions">
          <button
            className="pm-secondary-button"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            className="pm-primary-button"
            onClick={submit}
          >
            <Save size={17} />
            Create Project
          </button>
        </div>
      </div>
    </div>
  );
}
