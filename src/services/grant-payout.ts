import { Client, PrivateKey } from '@hiero-ledger/sdk';

import { createGrantToolkit } from '../agent/toolkit.js';
import { getConfig } from '../config/env.js';
import type { DecisionOutcome, GrantRequest, ReviewResult } from '../types/grants.js';
import { formatMockUsdc, usdToTokenUnits } from './token-utils.js';

export interface GrantPayoutResult {
  tokenAmount: number;
  displayAmount: number;
  tokenSymbol: string;
  tokenId: string;
  toolResult: unknown;
}

export type PayoutFailureKind = 'amount_cap_blocked' | 'review_policy_blocked' | 'execution_error';

export class GrantPayoutError extends Error {
  constructor(
    message: string,
    public readonly kind: PayoutFailureKind,
    public readonly toolResult?: unknown,
  ) {
    super(message);
    this.name = 'GrantPayoutError';
  }
}

export interface GrantPayoutOptions {
  /** Admin approvals skip GrantAmountPolicy entirely. */
  skipAmountCap?: boolean;
  /** @deprecated use skipAmountCap for admin payouts */
  capOverrideUsd?: number;
}

function createHederaClient(network: 'testnet' | 'mainnet', accountId: string, privateKey: string) {
  const client = network === 'mainnet' ? Client.forMainnet() : Client.forTestnet();
  return client.setOperator(accountId, PrivateKey.fromStringECDSA(privateKey));
}

function extractToolError(toolResult: unknown): string | null {
  if (!toolResult || typeof toolResult !== 'object') return null;
  const raw = (toolResult as { raw?: Record<string, unknown> }).raw;
  if (!raw) return null;
  if (typeof raw.error === 'string' && raw.error.trim()) {
    return raw.error;
  }
  return null;
}

function classifyPayoutError(message: string): PayoutFailureKind {
  if (message.includes('Grant Amount Policy')) {
    return 'amount_cap_blocked';
  }
  if (message.includes('Grant Review Policy')) {
    return 'review_policy_blocked';
  }
  return 'execution_error';
}

export async function executeGrantPayout(
  request: GrantRequest,
  review: ReviewResult,
  approvedUsd: number,
  policyAutoApproveUsd: number,
  options: GrantPayoutOptions = {},
): Promise<GrantPayoutResult> {
  const config = getConfig();
  const client = createHederaClient(config.DEFAULT_NETWORK, config.ACCOUNT_ID, config.PRIVATE_KEY);
  const tokenAmount = usdToTokenUnits(approvedUsd);
  const payoutCap = options.capOverrideUsd ?? policyAutoApproveUsd;

  try {
    const { disburseTool, context } = createGrantToolkit(config, client, payoutCap, {
      skipAmountCap: options.skipAmountCap,
    });

    const toolResult = await disburseTool.execute(client, context, {
      recipientAccountId: request.recipientAccountId,
      requestedUsd: request.requestedUsd,
      approvedUsd,
      tokenAmount,
      githubUrl: request.githubUrl,
      reviewDecision: 'auto_approve',
      reviewConfidence: review.confidence,
      reviewSummary: review.summary,
      riskFlags: review.riskFlags,
      grantMemo: request.grantMemo ?? `Grant:${request.applicantName}`,
    });

    const toolError = extractToolError(toolResult);
    if (toolError) {
      throw new GrantPayoutError(toolError, classifyPayoutError(toolError), toolResult);
    }

    const raw =
      toolResult && typeof toolResult === 'object' && 'raw' in toolResult
        ? (toolResult.raw as Record<string, unknown>)
        : {};

    return {
      tokenAmount,
      displayAmount: approvedUsd,
      tokenSymbol: 'mUSDC',
      tokenId: config.MOCK_USDC_TOKEN_ID,
      toolResult: {
        ...(typeof toolResult === 'object' && toolResult !== null ? toolResult : {}),
        raw: {
          ...raw,
          status: raw.status ?? 'SUCCESS',
          transactionId: raw.transactionId ?? null,
          recipientAccountId: request.recipientAccountId,
          treasuryAccountId: config.ACCOUNT_ID,
          tokenId: config.MOCK_USDC_TOKEN_ID,
        },
      },
    };
  } finally {
    client.close();
  }
}

export function formatPayoutMessage(payout: GrantPayoutResult): string {
  return `Paid ${formatMockUsdc(payout.displayAmount)} ($${payout.displayAmount} demo dollars)`;
}

export function resolveApprovedUsd(
  request: GrantRequest,
  review: ReviewResult,
  outcome: DecisionOutcome,
): number {
  if (outcome.approvedUsd > 0) {
    return outcome.approvedUsd;
  }
  return Math.min(
    request.requestedUsd,
    review.recommendedUsd > 0 ? review.recommendedUsd : request.requestedUsd,
  );
}
