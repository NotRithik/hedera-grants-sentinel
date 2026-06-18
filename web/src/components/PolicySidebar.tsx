import { useEffect, useState } from 'react';

import { fetchConfig } from '../api';
import type { PublicConfig } from '../types';

export function PolicySidebar() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchConfig()
      .then(setConfig)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load config'));
  }, []);

  return (
    <aside className="policy-sidebar">
      <h2>Treasury Policies</h2>
      <p className="muted sidebar-lede">
        <em>The LLM advises.</em> Deterministic rules and Agent Kit policies enforce payout.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      {config && (
        <>
          {config.programName && (
            <div className="program-banner">
              <strong>{config.programName}</strong>
              <p className="program-cap">
                Auto-approval cap · <strong>${config.grantAutoApproveUsd}</strong>
              </p>
            </div>
          )}

          {config.allowedThemes && config.allowedThemes.length > 0 && (
            <div className="theme-list">
              <h3>Active grant themes</h3>
              <ul>
                {config.allowedThemes.map(theme => (
                  <li key={theme.id}>
                    <strong>{theme.label}</strong>
                    <span>{theme.description}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <dl className="policy-list">
            <div>
              <dt>Auto-pay cap</dt>
              <dd>${config.grantAutoApproveUsd}</dd>
            </div>
            <div>
              <dt>Min confidence</dt>
              <dd>{(config.minReviewConfidence * 100).toFixed(0)}%</dd>
            </div>
            <div>
              <dt>Network</dt>
              <dd>{config.defaultNetwork}</dd>
            </div>
            <div>
              <dt>Mock USDC token</dt>
              <dd className="mono">{config.mockUsdcTokenId}</dd>
            </div>
            <div>
              <dt>Payout asset</dt>
              <dd>{config.mockUsdcSymbol} (1:1 with demo USD)</dd>
            </div>
            <div>
              <dt>Treasury account</dt>
              <dd className="mono">{config.accountId}</dd>
            </div>
            <div>
              <dt>HCS audit topic</dt>
              <dd className="mono">{config.hcsAuditTopicId}</dd>
            </div>
          </dl>
        </>
      )}

      <div className="policy-rules">
        <h3>Active guards</h3>
        <ul>
          <li>Only `disburse_grant` can move funds</li>
          <li>Raw `transfer_hbar` blocked by RejectToolPolicy</li>
          <li>GrantReviewPolicy requires safe review metadata</li>
          <li>GrantAmountPolicy blocks over-cap payouts</li>
          <li>HcsAuditTrailHook logs successful disbursements</li>
        </ul>
      </div>
    </aside>
  );
}
