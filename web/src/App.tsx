import { useEffect, useMemo, useState } from 'react';

import { fetchSamples, streamGrantReview } from './api';
import { GrantForm } from './components/GrantForm';
import { PolicySidebar } from './components/PolicySidebar';
import { ResultsPanel } from './components/ResultsPanel';
import { StepProgress } from './components/StepProgress';
import { SubmissionHistory } from './components/SubmissionHistory';
import type { FlowStepUpdate, GrantRequest, GrantRunResult } from './types';
import { upsertSubmissionHistory } from './submission-history';
import './App.css';

const EMPTY_REQUEST: GrantRequest = {
  applicantName: '',
  recipientAccountId: '',
  githubUrl: '',
  requestedUsd: 150,
  description: '',
};

export default function App() {
  const [form, setForm] = useState<GrantRequest>(EMPTY_REQUEST);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<Record<string, FlowStepUpdate>>({});
  const [result, setResult] = useState<GrantRunResult | null>(null);
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [samples, setSamples] = useState<Array<{ label: string; request: GrantRequest }>>([]);

  useEffect(() => {
    fetchSamples()
      .then(items =>
        setSamples(
          items.map(item => ({
            label: item.label ?? item.id,
            request: item.request,
          })),
        ),
      )
      .catch(() => {
        setSamples([]);
      });
  }, []);

  const cancelStream = useMemo(() => ({ current: null as (() => void) | null }), []);

  const handleSubmit = () => {
    setLoading(true);
    setError(null);
    setResult(null);
    setSteps({});
    cancelStream.current?.();

    cancelStream.current = streamGrantReview(form, {
      onStep: step => setSteps(current => ({ ...current, [step.id]: step })),
      onResult: payload => {
        setResult(payload);
        setLoading(false);
        if (payload.submissionId) {
          upsertSubmissionHistory({
            id: payload.submissionId,
            applicantName: payload.request.applicantName,
            githubUrl: payload.request.githubUrl,
            requestedUsd: payload.request.requestedUsd,
            submittedAt: new Date().toISOString(),
            decision: payload.outcome.decision,
            status: payload.submissionStatus ?? payload.outcome.decision,
          });
          setHistoryKey(payload.submissionId);
        }
      },
      onError: message => {
        setError(message);
        setLoading(false);
      },
    });
  };

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-inner">
          <p className="eyebrow">Hedera Agent Kit · Policy-Governed Treasury</p>
          <h1>
            Grants <em>Sentinel</em>
          </h1>
          <p className="hero-copy">
            <em>AI reviews public GitHub submissions</em>, but deterministic policies control
            payout.
          </p>
        </div>
        <div className="hero-rule" aria-hidden="true" />
      </header>

      <main className="layout">
        <div className="main-column">
          <GrantForm
            value={form}
            onChange={setForm}
            onSubmit={handleSubmit}
            loading={loading}
            onLoadSample={setForm}
            sampleLabels={samples}
          />

          {error && <div className="alert alert-error">{error}</div>}

          <StepProgress steps={steps} active={loading || Object.keys(steps).length > 0} />
          <SubmissionHistory refreshKey={historyKey} />
          <ResultsPanel result={result} />
        </div>

        <PolicySidebar />
      </main>
    </div>
  );
}
