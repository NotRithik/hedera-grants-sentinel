import { useEffect, useState } from 'react';

import { fetchGrantSubmission } from '../api';
import {
  loadSubmissionHistory,
  removeSubmissionFromHistory,
  type StoredSubmissionEntry,
} from '../submission-history';

function decisionLabel(decision: string): string {
  if (decision === 'auto_approve') return 'Paid / approved';
  if (decision === 'manual_review') return 'Cap blocked';
  return 'Rejected';
}

interface SubmissionHistoryProps {
  refreshKey?: string | null;
}

export function SubmissionHistory({ refreshKey }: SubmissionHistoryProps) {
  const [entries, setEntries] = useState<StoredSubmissionEntry[]>([]);
  const [hydrating, setHydrating] = useState(false);

  useEffect(() => {
    const stored = loadSubmissionHistory();
    setEntries(stored);

    if (stored.length === 0) return;

    setHydrating(true);
    void Promise.all(
      stored.map(async entry => {
        try {
          const remote = await fetchGrantSubmission(entry.id);
          return {
            ...entry,
            status: remote.status,
            decision: remote.outcome.decision,
          };
        } catch {
          return entry;
        }
      }),
    )
      .then(refreshed => setEntries(refreshed))
      .finally(() => setHydrating(false));
  }, [refreshKey]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <section className="panel history-panel">
      <div className="panel-header">
        <div>
          <h2>Your Submissions</h2>
          <p className="muted">
            Stored locally in this browser{hydrating ? ' · refreshing status…' : ''}.
          </p>
        </div>
      </div>
      <ul className="history-list">
        {entries.map(entry => (
          <li key={entry.id} className="history-item">
            <div>
              <strong>{entry.applicantName}</strong>
              <span className="muted">
                ${entry.requestedUsd} · {decisionLabel(entry.decision)} · {entry.status}
              </span>
              <span className="muted mono">{entry.id}</span>
            </div>
            <button
              type="button"
              className="history-remove"
              onClick={() => setEntries(removeSubmissionFromHistory(entry.id))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
