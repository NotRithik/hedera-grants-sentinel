import { getConfig, getPublicConfig } from './config/env.js';
import { loadThemePolicy } from './config/theme-policy.js';
import { decideGrantOutcome, describeDecision } from './services/decision-engine.js';
import { createGrantSubmission } from './services/grant-ledger.js';
import {
  executeGrantPayout,
  formatPayoutMessage,
  GrantPayoutError,
  resolveApprovedUsd,
} from './services/grant-payout.js';
import { fetchGitHubEvidence } from './services/github-fetcher.js';
import { buildReviewPacketMarkdown, writeReviewPacket } from './services/review-packet.js';
import { reviewGrantSubmission } from './services/review-llm.js';
import { classifyGrantTheme } from './services/theme-classifier.js';
import type { DecisionOutcome, GrantRequest, GrantRunResult } from './types/grants.js';

export type FlowStepId =
  | 'fetch_github'
  | 'theme_classify'
  | 'llm_review'
  | 'decision'
  | 'review_packet'
  | 'payout';

export interface FlowStepUpdate {
  id: FlowStepId;
  label: string;
  status: 'running' | 'done' | 'skipped' | 'error';
  message?: string;
}

export interface GrantFlowOptions {
  onStep?: (step: FlowStepUpdate) => void;
}

function emit(options: GrantFlowOptions | undefined, step: FlowStepUpdate) {
  options?.onStep?.(step);
}

async function queueForManualReview(
  request: GrantRequest,
  evidence: GrantRunResult['evidence'],
  review: GrantRunResult['review'],
  themeClassification: GrantRunResult['themeClassification'],
  manualOutcome: DecisionOutcome,
): Promise<{
  reviewPacketPath: string;
  reviewPacketId: string;
  reviewPacketMarkdown: string;
}> {
  const packetPaths = await writeReviewPacket({
    request,
    evidence,
    review,
    outcome: manualOutcome,
    themeClassification,
  });
  const reviewPacketMarkdown = buildReviewPacketMarkdown({
    request,
    evidence,
    review,
    outcome: manualOutcome,
    themeClassification,
  });
  const reviewPacketId = packetPaths.markdownPath.split('/').pop()?.replace('.md', '') ?? '';

  return {
    reviewPacketPath: packetPaths.markdownPath,
    reviewPacketId,
    reviewPacketMarkdown,
  };
}

export async function runGrantFlow(
  request: GrantRequest,
  options?: GrantFlowOptions,
): Promise<GrantRunResult> {
  const config = getConfig();
  const themePolicy = await loadThemePolicy();
  const minApproveConfidence = themePolicy.minApproveConfidence;

  emit(options, {
    id: 'fetch_github',
    label: 'Fetching public GitHub evidence',
    status: 'running',
  });

  const evidence = await fetchGitHubEvidence(request.githubUrl);

  emit(options, {
    id: 'fetch_github',
    label: 'Fetching public GitHub evidence',
    status: 'done',
    message: `Fetched ${evidence.files.length} files (${evidence.totalBytes} bytes) from ${evidence.kind}`,
  });

  emit(options, {
    id: 'theme_classify',
    label: 'Classifying grant theme',
    status: 'running',
  });

  const themeClassification = classifyGrantTheme(request, evidence, themePolicy);

  emit(options, {
    id: 'theme_classify',
    label: 'Classifying grant theme',
    status: 'done',
    message: themeClassification.noThemeMatch
      ? 'No allowed theme matched'
      : themeClassification.ambiguous
        ? `Ambiguous theme match (${themeClassification.themeScores.map(entry => entry.themeId).join(', ')})`
        : `Matched theme: ${themeClassification.selectedThemeId}`,
  });

  emit(options, {
    id: 'llm_review',
    label: 'Running structured LLM review',
    status: 'running',
  });

  const review = await reviewGrantSubmission(request, evidence, config, themeClassification);

  emit(options, {
    id: 'llm_review',
    label: 'Running structured LLM review',
    status: 'done',
    message: `Confidence ${(review.confidence * 100).toFixed(1)}% — ${review.summary}`,
  });

  emit(options, {
    id: 'decision',
    label: 'Applying deterministic decision engine',
    status: 'running',
  });

  let outcome = decideGrantOutcome(
    request,
    review,
    config,
    themeClassification,
    themePolicy.rejectIfNoThemeMatch,
    minApproveConfidence,
  );

  emit(options, {
    id: 'decision',
    label: 'Applying deterministic decision engine',
    status: 'done',
    message: `${describeDecision(outcome.decision)}: ${outcome.reasons.join('; ')}`,
  });

  const publicConfig = getPublicConfig();
  publicConfig.programName = themePolicy.programName;
  publicConfig.programId = themePolicy.programId;
  publicConfig.grantAutoApproveUsd = themePolicy.autoApproveUsd;
  publicConfig.minReviewConfidence = minApproveConfidence;
  publicConfig.allowedThemes = themePolicy.allowedThemes.map(theme => ({
    id: theme.id,
    label: theme.label,
    description: theme.description,
  }));

  const result: GrantRunResult = {
    request,
    evidence,
    themeClassification,
    review,
    outcome,
    publicConfig,
  };

  if (outcome.decision === 'reject') {
    const submission = await createGrantSubmission({
      request,
      themeClassification,
      review,
      outcome,
    });

    result.submissionId = submission.id;
    result.submissionStatus = submission.status;

    emit(options, {
      id: 'review_packet',
      label: 'Writing human review packet',
      status: 'skipped',
      message: 'Rejected — no review packet required',
    });

    emit(options, {
      id: 'payout',
      label: 'Executing guarded payout',
      status: 'skipped',
      message: 'Payout skipped — submission rejected',
    });

    return result;
  }

  emit(options, {
    id: 'review_packet',
    label: 'Writing human review packet',
    status: 'skipped',
    message: 'Auto-approved — review packet not required unless cap blocks payout',
  });

  emit(options, {
    id: 'payout',
    label: 'Executing guarded payout',
    status: 'running',
  });

  const approvedUsd = resolveApprovedUsd(request, review, outcome);

  try {
    const payout = await executeGrantPayout(request, review, approvedUsd, themePolicy.autoApproveUsd);

    result.payout = payout;

    const submission = await createGrantSubmission({
      request,
      themeClassification,
      review,
      outcome,
      payout,
    });

    result.submissionId = submission.id;
    result.submissionStatus = submission.status;

    emit(options, {
      id: 'payout',
      label: 'Executing guarded payout',
      status: 'done',
      message: formatPayoutMessage(payout),
    });

    return result;
  } catch (error) {
    if (error instanceof GrantPayoutError && error.kind === 'amount_cap_blocked') {
      const manualOutcome: DecisionOutcome = {
        decision: 'manual_review',
        reasons: [
          request.requestedUsd !== approvedUsd
            ? `Grant Amount Policy blocked payout — $${approvedUsd} approved ($${request.requestedUsd} requested) exceeds auto-pay cap ($${themePolicy.autoApproveUsd})`
            : `Grant Amount Policy blocked payout — $${approvedUsd} exceeds auto-pay cap ($${themePolicy.autoApproveUsd})`,
          themePolicy.manualReviewDescription,
        ],
        approvedUsd,
      };

      outcome = manualOutcome;
      result.outcome = manualOutcome;

      emit(options, {
        id: 'review_packet',
        label: 'Writing human review packet',
        status: 'running',
      });

      const packet = await queueForManualReview(
        request,
        evidence,
        review,
        themeClassification,
        manualOutcome,
      );

      result.reviewPacketPath = packet.reviewPacketPath;
      result.reviewPacketId = packet.reviewPacketId;
      result.reviewPacketMarkdown = packet.reviewPacketMarkdown;

      const submission = await createGrantSubmission({
        request,
        themeClassification,
        review,
        outcome: manualOutcome,
        reviewPacketPath: packet.reviewPacketPath,
        reviewPacketId: packet.reviewPacketId,
      });

      result.submissionId = submission.id;
      result.submissionStatus = submission.status;

      emit(options, {
        id: 'review_packet',
        label: 'Writing human review packet',
        status: 'done',
        message: `Queued for admin review — submission ${submission.id}`,
      });

      emit(options, {
        id: 'payout',
        label: 'Executing guarded payout',
        status: 'done',
        message: 'Blocked by Grant Amount Policy — escalated to admin queue',
      });

      return result;
    }

    emit(options, {
      id: 'payout',
      label: 'Executing guarded payout',
      status: 'error',
      message: error instanceof Error ? error.message : 'Payout failed',
    });

    throw error;
  }
}
