
import { History, Clock, Trash2 } from 'lucide-react';
import type { ProjectHistoryItem } from '../../types/project';

interface ProjectHistoryProps {
  history: ProjectHistoryItem[];
  onClear: () => void;
}

export default function ProjectHistory({
  history,
  onClear
}: ProjectHistoryProps) {
  return (
    <section className="pm-history-section">
      <div className="pm-section-title">
        <div className="pm-history-title">
          <History size={19} />
          <h2>Recent Activity</h2>
        </div>

        {history.length > 0 && (
          <button
            className="pm-clear-history"
            onClick={onClear}
          >
            <Trash2 size={15} />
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
          {history.slice(0, 20).map((item) => (
            <div className="pm-history-item" key={item.id}>
              <div className="pm-history-icon">
                <History size={16} />
              </div>

              <div>
                <strong>{item.action}</strong>
                <span>{item.projectName}</span>
              </div>

              <time>
                <Clock size={13} />
                {new Date(item.createdAt).toLocaleString()}
              </time>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
