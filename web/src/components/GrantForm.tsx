import type { GrantRequest } from '../types';

function formatFixtureLabel(label: string): string {
  return label.replace(/^Test\s+/i, '');
}

interface GrantFormProps {
  value: GrantRequest;
  onChange: (value: GrantRequest) => void;
  onSubmit: () => void;
  loading: boolean;
  onLoadSample: (request: GrantRequest) => void;
  sampleLabels: Array<{ label: string; request: GrantRequest }>;
}

export function GrantForm({
  value,
  onChange,
  onSubmit,
  loading,
  onLoadSample,
  sampleLabels,
}: GrantFormProps) {
  const update = <K extends keyof GrantRequest>(key: K, next: GrantRequest[K]) => {
    onChange({ ...value, [key]: next });
  };

  return (
    <section className="panel grant-form">
      <div className="panel-header panel-header-solo">
        <div>
          <h2>Submit Grant Request</h2>
          <p className="muted">GitHub repo URL, PR URL, or local fixture (`local://repo-name`).</p>
        </div>
      </div>

      {sampleLabels.length > 0 && (
        <div className="fixture-strip" aria-label="Demo submission fixtures">
          <p className="fixture-strip-label">Demo fixtures</p>
          <div className="fixture-buttons">
            {sampleLabels.map(sample => (
              <button
                key={sample.label}
                type="button"
                className="btn btn-secondary fixture-btn"
                disabled={loading}
                onClick={() => onLoadSample(sample.request)}
              >
                <span className="fixture-btn-title">{formatFixtureLabel(sample.label)}</span>
                <span className="fixture-btn-meta">${sample.request.requestedUsd}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        onSubmit={event => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="form-grid">
          <label>
            Applicant name
            <input
              value={value.applicantName}
              onChange={event => update('applicantName', event.target.value)}
              required
            />
          </label>

          <label>
            Recipient account ID
            <input
              value={value.recipientAccountId}
              onChange={event => update('recipientAccountId', event.target.value)}
              placeholder="0.0.12345"
              pattern="0\.0\.\d+"
              required
            />
          </label>

          <label className="span-2">
            GitHub or local fixture URL
            <input
              type="text"
              value={value.githubUrl}
              onChange={event => update('githubUrl', event.target.value)}
              placeholder="local://hedera-wallet-actions-kit or https://github.com/org/repo"
              required
            />
          </label>

          <label>
            Requested USD
            <input
              type="number"
              min="1"
              step="1"
              value={value.requestedUsd}
              onChange={event => update('requestedUsd', Number(event.target.value))}
              required
            />
          </label>

          <label>
            Grant memo (optional)
            <input
              value={value.grantMemo ?? ''}
              onChange={event => update('grantMemo', event.target.value || undefined)}
              placeholder="Grant:Applicant Name"
            />
          </label>

          <label className="span-2">
            Description
            <textarea
              rows={4}
              value={value.description}
              onChange={event => update('description', event.target.value)}
              minLength={10}
              required
            />
          </label>
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Processing grant…' : 'Run Grants Sentinel Review'}
        </button>
      </form>
    </section>
  );
}
