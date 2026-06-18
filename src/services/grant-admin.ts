import { loadThemePolicy } from '../config/theme-policy.js';
import {
  assertCanDecide,
  getGrantSubmission,
  updateGrantSubmission,
  type GrantSubmission,
} from './grant-ledger.js';
import { executeGrantPayout, resolveApprovedUsd } from './grant-payout.js';

export async function approveGrantSubmission(
  id: string,
  note?: string,
  decidedBy = 'admin',
): Promise<GrantSubmission> {
  const submission = await getGrantSubmission(id);
  if (!submission) {
    throw new Error(`Grant submission not found: ${id}`);
  }
  assertCanDecide(submission);

  const themePolicy = await loadThemePolicy();
  const approvedUsd = resolveApprovedUsd(submission.request, submission.review, submission.outcome);

  try {
    const payout = await executeGrantPayout(
      submission.request,
      submission.review,
      approvedUsd,
      themePolicy.autoApproveUsd,
      { skipAmountCap: true },
    );

    return updateGrantSubmission(id, {
      status: 'paid',
      payout,
      adminDecision: {
        action: 'approved',
        decidedBy,
        note,
        decidedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await updateGrantSubmission(id, {
      status: 'approval_failed',
      adminDecision: {
        action: 'approved',
        decidedBy,
        note: note ? `${note} | payout error: ${message}` : `payout error: ${message}`,
        decidedAt: new Date().toISOString(),
      },
    });
    throw error;
  }
}

export async function rejectGrantSubmission(
  id: string,
  note?: string,
  decidedBy = 'admin',
): Promise<GrantSubmission> {
  const submission = await getGrantSubmission(id);
  if (!submission) {
    throw new Error(`Grant submission not found: ${id}`);
  }
  assertCanDecide(submission);

  return updateGrantSubmission(id, {
    status: 'rejected',
    adminDecision: {
      action: 'rejected',
      decidedBy,
      note,
      decidedAt: new Date().toISOString(),
    },
  });
}
