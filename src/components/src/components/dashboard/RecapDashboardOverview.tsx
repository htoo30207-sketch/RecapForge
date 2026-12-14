
import { useMemo } from 'react';

type Project = {
  id: string;
  name: string;
  status: 'draft' | 'processing' | 'completed' | 'failed';
  updatedAt?: string;
};

type Props = {
  projects?: Project[];
  onCreateProject?: () => void;
  onOpenProject?: (id: string) => void;
};

export default function RecapDashboardOverview({
  projects = [],
  onCreateProject,
  onOpenProject,
}: Props) {
  const stats = useMemo(() => ({
    total: projects.length,
    completed: projects.filter(p => p.status === 'completed').length,
    processing: projects.filter(p => p.status === 'processing').length,
    draft: projects.filter(p => p.status === 'draft').length,
    failed: projects.filter(p => p.status === 'failed').length,
  }), [projects]);

  const completion = stats.total
    ? Math.round((stats.completed / stats.total) * 100)
    : 0;

  const cards = [
    { label: 'Total Projects', value: stats.total, color: 'text-white' },
    { label: 'Completed', value: stats.completed, color: 'text-green-400' },
    { label: 'Processing', value: stats.processing, color: 'text-blue-400' },
    { label: 'Drafts', value: stats.draft, color: 'text-yellow-400' },
  ];

  return (
    <section className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-purple-400">
            RecapForge Studio
          </p>
          <h2 className="mt-1 text-2xl font-bold">
            Production Overview
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            သင့် Movie Recap Production အခြေအနေ
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateProject}
          className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold hover:bg-purple-500"
        >
          + New Recap Project
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(card => (
          <div
            key={card.label}
            className="rounded-2xl border border-white/10 bg-[#151522] p-4"
          >
            <p className="text-xs text-gray-400">{card.label}</p>
            <p className={`mt-2 text-3xl font-bold ${card.color}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#151522] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Production Success</h3>
            <p className="mt-1 text-xs text-gray-400">
              ပြီးစီးပြီးသော Project ရာခိုင်နှုန်း
            </p>
          </div>
          <span className="text-2xl font-bold text-purple-400">
            {completion}%
          </span>
        </div>

        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-purple-500 transition-all"
            style={{ width: `${completion}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-400">
          <span>Completed: {stats.completed}</span>
          <span>Failed: {stats.failed}</span>
          <span>Remaining: {stats.total - stats.completed}</span>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#151522] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">Recent Projects</h3>
          <span className="text-xs text-gray-500">
            {projects.length} Projects
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 py-10 text-center">
            <p className="text-gray-300">Project မရှိသေးပါ။</p>
            <p className="mt-1 text-xs text-gray-500">
              New Recap Project ကိုနှိပ်ပြီး စတင်နိုင်ပါတယ်။
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {projects.slice(0, 5).map(project => (
              <button
                type="button"
                key={project.id}
                onClick={() => onOpenProject?.(project.id)}
                className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/[0.04] p-3 text-left hover:bg-white/[0.08]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {project.name}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {project.updatedAt
                      ? new Date(project.updatedAt).toLocaleDateString()
                      : 'Date unavailable'}
                  </p>
                </div>

                <span className={`shrink-0 rounded-lg px-2 py-1 text-xs ${
                  project.status === 'completed'
                    ? 'bg-green-500/15 text-green-400'
                    : project.status === 'processing'
                      ? 'bg-blue-500/15 text-blue-400'
                      : project.status === 'failed'
                        ? 'bg-red-500/15 text-red-400'
                        : 'bg-yellow-500/15 text-yellow-400'
                }`}>
                  {project.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
