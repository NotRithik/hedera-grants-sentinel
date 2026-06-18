import type { FlowStepUpdate } from '../types';

const STEP_ORDER = [
  'fetch_github',
  'theme_classify',
  'llm_review',
  'decision',
  'review_packet',
  'payout',
] as const;

const STEP_LABELS: Record<(typeof STEP_ORDER)[number], string> = {
  fetch_github: 'Fetch GitHub evidence',
  theme_classify: 'Classify grant theme',
  llm_review: 'Structured LLM review',
  decision: 'Deterministic decision engine',
  review_packet: 'Human review packet',
  payout: 'Guarded payout + HCS audit',
};

interface StepProgressProps {
  steps: Record<string, FlowStepUpdate>;
  active: boolean;
}

function statusIcon(status?: FlowStepUpdate['status']) {
  switch (status) {
    case 'running':
      return '…';
    case 'done':
      return '✓';
    case 'skipped':
      return '–';
    case 'error':
      return '!';
    default:
      return '○';
  }
}

export function StepProgress({ steps, active }: StepProgressProps) {
  if (!active && Object.keys(steps).length === 0) {
    return null;
  }

  return (
    <section className="panel step-progress">
      <h2>Pipeline Progress</h2>
      <ol>
        {STEP_ORDER.map(id => {
          const step = steps[id];
          const status = step?.status;
          return (
            <li key={id} className={`step step-${status ?? 'pending'}`}>
              <span className="step-icon">{statusIcon(status)}</span>
              <div>
                <strong>{step?.label ?? STEP_LABELS[id]}</strong>
                {step?.message && <p className="muted">{step.message}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
