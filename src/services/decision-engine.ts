import type { AppConfig } from '../config/env.js';
import {
  SEVERE_RISK_FLAGS,
  type DecisionOutcome,
  type FinalDecision,
  type GrantRequest,
  type ReviewResult,
  type ThemeClassification,
} from '../types/grants.js';

function matchingSevereFlags(riskFlags: string[]): string[] {
  const normalized = riskFlags.map(flag => flag.toLowerCase().trim());
  return SEVERE_RISK_FLAGS.filter(flag => normalized.includes(flag));
}

function isValidAccountId(accountId: string): boolean {
  return /^0\.0\.\d+$/.test(accountId);
}

export function decideGrantOutcome(
  request: GrantRequest,
  review: ReviewResult,
  config: AppConfig,
  classification: ThemeClassification,
  rejectIfNoThemeMatch = true,
  minApproveConfidence = config.MIN_REVIEW_CONFIDENCE,
): DecisionOutcome {
  if (!isValidAccountId(request.recipientAccountId)) {
    return {
      decision: 'reject',
      reasons: ['Recipient account ID format is invalid'],
      approvedUsd: 0,
    };
  }

  if (classification.noThemeMatch && rejectIfNoThemeMatch) {
    return {
      decision: 'reject',
      reasons: [
        'No allowed grant theme matched this submission',
        classification.matchedSignals.length
          ? `Signals inspected: ${classification.matchedSignals.join(', ')}`
          : 'No Hedera theme signals detected in repo evidence',
      ],
      approvedUsd: 0,
    };
  }

  const severeFlags = matchingSevereFlags(review.riskFlags);
  if (severeFlags.length > 0) {
    return {
      decision: 'reject',
      reasons: [`Severe risk flags detected: ${severeFlags.join(', ')}`],
      approvedUsd: 0,
    };
  }

  if (review.decision === 'reject') {
    return {
      decision: 'reject',
      reasons: ['LLM review recommended rejection', review.reasoning],
      approvedUsd: 0,
    };
  }

  if (review.confidence < minApproveConfidence) {
    return {
      decision: 'reject',
      reasons: [
        `Confidence ${review.confidence.toFixed(2)} is below approval threshold ${minApproveConfidence}`,
      ],
      approvedUsd: 0,
    };
  }

  const approvedUsd = Math.min(
    request.requestedUsd,
    review.recommendedUsd > 0 ? review.recommendedUsd : request.requestedUsd,
  );

  return {
    decision: 'auto_approve',
    reasons: [
      'LLM review passed — attempting guarded payout via Agent Kit',
      classification.selectedThemeId
        ? `Theme: ${classification.selectedThemeId}`
        : 'Theme checks passed',
      `Confidence ${(review.confidence * 100).toFixed(1)}%`,
    ],
    approvedUsd,
  };
}

export function describeDecision(decision: FinalDecision): string {
  switch (decision) {
    case 'auto_approve':
      return 'Approved for payout attempt';
    case 'manual_review':
      return 'Blocked by disbursement cap — admin review required';
    case 'reject':
      return 'Rejected';
  }
}
