import {
  extractTransactionId,
  hashscanAccountUrl,
  hashscanTokenUrl,
  hashscanTopicUrl,
  hashscanTransactionUrl,
} from '../api';
import type { GrantRunResult } from '../types';

interface ResultsPanelProps {
  result: GrantRunResult | null;
}

function decisionClass(decision: string): string {
  if (decision === 'auto_approve') return 'badge-success';
  if (decision === 'manual_review') return 'badge-warning';
  return 'badge-danger';
}

function decisionLabel(decision: string): string {
  if (decision === 'auto_approve') return 'Approved';
  if (decision === 'manual_review') return 'Cap blocked — admin review';
  return 'Rejected';
}

export function ResultsPanel({ result }: ResultsPanelProps) {
  if (!result) return null;

  const network = result.publicConfig.defaultNetwork;
  const txId = result.payout ? extractTransactionId(result.payout.toolResult) : null;
  const txUrl = txId ? hashscanTransactionUrl(network, txId) : null;

  return (
    <section className="panel results-panel">
      <div className="panel-header">
        <div>
          <h2>Review Results</h2>
          <p className="muted">Full CLI output: evidence, review, decision, payout or review packet.</p>
        </div>
        <span className={`badge ${decisionClass(result.outcome.decision)}`}>
          {decisionLabel(result.outcome.decision)}
        </span>
      </div>

      <div className="results-grid">
        <article className="result-card">
          <h3>Decision</h3>
          {result.submissionId && (
            <p className="muted">
              Submission ID: <code>{result.submissionId}</code>
              {result.submissionStatus ? ` · status: ${result.submissionStatus}` : ''}
            </p>
          )}
          {result.outcome.decision === 'manual_review' && (
            <p>
              <strong>Grant Amount Policy</strong> blocked automatic payout because the approved
              amount exceeds the auto-pay cap. An admin can approve and pay from the admin panel.
            </p>
          )}
          <ul>
            {result.outcome.reasons.map(reason => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          {result.outcome.approvedUsd > 0 && (
            <p>
              Approved amount: <strong>${result.outcome.approvedUsd}</strong>
            </p>
          )}
        </article>

        <article className="result-card">
          <h3>Theme Classification</h3>
          <p>
            Program: <strong>{result.publicConfig.programName ?? 'Hedera Ecosystem Grants'}</strong>
          </p>
          <p>
            Selected theme:{' '}
            <strong>{result.themeClassification.selectedThemeId ?? 'none'}</strong>
          </p>
          <p className="muted">
            Confidence: {(result.themeClassification.classificationConfidence * 100).toFixed(1)}%
            {result.themeClassification.noThemeMatch ? ' · no allowed theme match' : ''}
            {result.themeClassification.ambiguous ? ' · ambiguous match' : ''}
          </p>
          {result.themeClassification.matchedSignals.length > 0 && (
            <div className="flag-list">
              {result.themeClassification.matchedSignals.map(signal => (
                <span key={signal} className="flag">
                  {signal}
                </span>
              ))}
            </div>
          )}
        </article>

        <article className="result-card">
          <h3>LLM Review</h3>
          <p>{result.review.summary}</p>
          <div className="score-row">
            <span>Ecosystem fit: {result.review.ecosystemFitScore}/10</span>
            <span>Code quality: {result.review.codeQualityScore}/10</span>
            <span>Confidence: {(result.review.confidence * 100).toFixed(1)}%</span>
            <span>Recommended: ${result.review.recommendedUsd}</span>
          </div>
          <p className="muted">{result.review.reasoning}</p>
          {result.review.riskFlags.length > 0 && (
            <div className="flag-list">
              {result.review.riskFlags.map(flag => (
                <span key={flag} className="flag">
                  {flag}
                </span>
              ))}
            </div>
          )}
        </article>

        <article className="result-card span-2">
          <h3>GitHub Evidence</h3>
          <div className="meta-row">
            <span>{result.evidence.kind === 'pull_request' ? 'Pull request' : 'Repository'}</span>
            <span>
              {result.evidence.owner}/{result.evidence.repo}
            </span>
            <span>{result.evidence.metadata.stars} stars</span>
            <span>{result.evidence.files.length} files / {result.evidence.totalBytes} bytes</span>
          </div>
          {result.evidence.metadata.description && (
            <p className="muted">{result.evidence.metadata.description}</p>
          )}
          <details>
            <summary>Inspected files ({result.evidence.files.length})</summary>
            <div className="file-list">
              {result.evidence.files.map(file => (
                <details key={file.path}>
                  <summary>
                    {file.path} ({file.bytes} bytes)
                  </summary>
                  <pre>{file.content}</pre>
                </details>
              ))}
            </div>
          </details>
          {result.evidence.readme && (
            <details>
              <summary>README excerpt</summary>
              <pre>{result.evidence.readme.slice(0, 4000)}</pre>
            </details>
          )}
        </article>

        {result.payout && (
          <article className="result-card span-2 payout-card">
            <h3>Payout Executed</h3>
            <p>
              Sent <strong>{result.payout.displayAmount} {result.payout.tokenSymbol}</strong>{' '}
              (demo stablecoin — $1 requested = 1 {result.payout.tokenSymbol})
            </p>
            <div className="link-row">
              <a
                href={hashscanAccountUrl(network, result.request.recipientAccountId)}
                target="_blank"
                rel="noreferrer"
              >
                View recipient on HashScan
              </a>
              <a
                href={hashscanTokenUrl(network, result.payout.tokenId)}
                target="_blank"
                rel="noreferrer"
              >
                View {result.payout.tokenSymbol} token
              </a>
              <a
                href={hashscanTopicUrl(network, result.publicConfig.hcsAuditTopicId)}
                target="_blank"
                rel="noreferrer"
              >
                View HCS audit topic
              </a>
              {txUrl && (
                <a href={txUrl} target="_blank" rel="noreferrer">
                  View transaction
                </a>
              )}
            </div>
            <details>
              <summary>Raw tool result</summary>
              <pre>{JSON.stringify(result.payout.toolResult, null, 2)}</pre>
            </details>
          </article>
        )}

        {result.reviewPacketMarkdown && (
          <article className="result-card span-2">
            <h3>Human Review Packet</h3>
            <p className="muted">
              Escalated submissions write the same packet the CLI produces under
              `artifacts/review-packets/`.
            </p>
            <pre className="packet-preview">{result.reviewPacketMarkdown}</pre>
          </article>
        )}
      </div>
    </section>
  );
}
