
import { useMemo, useState } from 'react';

type WorkflowStep = {
  id: string;
  title: string;
  description: string;
};

const workflowSteps: WorkflowStep[] = [
  {
    id: 'import',
    title: 'Video Import',
    description: 'ရုပ်ရှင်ဗီဒီယိုကို ထည့်သွင်းပါ။',
  },
  {
    id: 'scenes',
    title: 'Scene Detection',
    description: 'Scene များကို ရှာဖွေပြီး စီစဉ်ပါ။',
  },
  {
    id: 'analysis',
    title: 'Story Analysis',
    description: 'ဇာတ်လမ်း၊ ဇာတ်ကောင်နှင့် အဓိကဖြစ်ရပ်များကို ခွဲခြမ်းစိတ်ဖြာပါ။',
  },
  {
    id: 'script',
    title: 'Script Generation',
    description: 'Recap Script နှင့် Opening Hook ထုတ်လုပ်ပါ။',
  },
  {
    id: 'translation',
    title: 'Myanmar Translation',
    description: 'မြန်မာဘာသာဖြင့် သဘာဝကျကျ ပြန်ဆိုပါ။',
  },
  {
    id: 'quality',
    title: 'Script Quality Check',
    description: 'ID၊ စာသားနှင့် ဘာသာစကားပုံစံကို စစ်ဆေးပါ။',
  },
  {
    id: 'voice',
    title: 'Voice Generation',
    description: 'မြန်မာအသံဖြင့် Narration ထုတ်လုပ်ပါ။',
  },
  {
    id: 'subtitle',
    title: 'Subtitle Editing',
    description: 'စာတန်းထိုးများကို ပြင်ဆင်ပါ။',
  },
  {
    id: 'editing',
    title: 'Video Editing',
    description: 'Video Effect၊ Logo နှင့် BGM ပြင်ဆင်ပါ။',
  },
  {
    id: 'export',
    title: 'Final Export',
    description: 'နောက်ဆုံး Video ကို Export ထုတ်ပါ။',
  },
];

type Props = {
  projectName?: string;
  onOpenStep?: (stepId: string) => void;
};

export default function RecapWorkflowPanel({
  projectName = 'Untitled Recap',
  onOpenStep,
}: Props) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [activeStep, setActiveStep] = useState('import');

  const progress = useMemo(
    () => Math.round((completed.length / workflowSteps.length) * 100),
    [completed.length]
  );

  const toggleStep = (id: string) => {
    setCompleted((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  };

  const openStep = (id: string) => {
    setActiveStep(id);
    onOpenStep?.(id);
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-purple-400">
            Production Workflow
          </p>
          <h2 className="mt-1 text-xl font-bold">
            Recap Workflow Manager
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Project: {projectName}
          </p>
        </div>

        <span className="rounded-lg bg-purple-500/15 px-3 py-2 text-sm font-semibold text-purple-300">
          {progress}% Complete
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-purple-500 transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-white/5 p-3">
          <p className="text-xs text-gray-400">Total Steps</p>
          <p className="mt-1 text-2xl font-bold">
            {workflowSteps.length}
          </p>
        </div>

        <div className="rounded-xl bg-white/5 p-3">
          <p className="text-xs text-gray-400">Completed</p>
          <p className="mt-1 text-2xl font-bold text-green-400">
            {completed.length}
          </p>
        </div>

        <div className="rounded-xl bg-white/5 p-3">
          <p className="text-xs text-gray-400">Remaining</p>
          <p className="mt-1 text-2xl font-bold text-yellow-400">
            {workflowSteps.length - completed.length}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {workflowSteps.map((step, index) => {
          const isDone = completed.includes(step.id);
          const isActive = activeStep === step.id;

          return (
            <div
              key={step.id}
              className={`rounded-xl border p-3 transition ${
                isActive
                  ? 'border-purple-500 bg-purple-500/10'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  aria-label={
                    isDone
                      ? `${step.title} ကို မပြီးသေးဟု ပြောင်းရန်`
                      : `${step.title} ပြီးကြောင်း မှတ်ရန်`
                  }
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                    isDone
                      ? 'border-green-500 bg-green-500 text-white'
                      : 'border-white/20 text-gray-400'
                  }`}
                >
                  {isDone ? '✓' : index + 1}
                </button>

                <button
                  type="button"
                  onClick={() => openStep(step.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p
                    className={`font-semibold ${
                      isDone ? 'text-green-400' : 'text-white'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    {step.description}
                  </p>
                </button>

                <span
                  className={`shrink-0 text-xs ${
                    isDone ? 'text-green-400' : 'text-gray-500'
                  }`}
                >
                  {isDone ? 'Done' : 'Pending'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            const next = workflowSteps.find(
              (step) => !completed.includes(step.id)
            );
            if (next) openStep(next.id);
          }}
          className="flex-1 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold hover:bg-purple-500"
        >
          Next Pending Step
        </button>

        <button
          type="button"
          onClick={() => {
            setCompleted([]);
            setActiveStep('import');
          }}
          className="rounded-xl border border-white/15 px-4 py-3 text-sm hover:bg-white/10"
        >
          Reset
        </button>
      </div>

      <p className="text-xs text-gray-500">
        Workflow အခြေအနေကို လက်ရှိ Component ထဲမှာသာ မှတ်သားထားပါတယ်။
        Project အလိုက် အမြဲတမ်းသိမ်းဆည်းရန် နောက်ပိုင်း Project Service
        နှင့် ချိတ်ဆက်ရပါမယ်။
      </p>
    </section>
  );
}
