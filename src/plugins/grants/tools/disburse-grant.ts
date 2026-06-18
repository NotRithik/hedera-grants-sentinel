import { z } from 'zod';
import {
  AccountId,
  Client,
  TokenId,
  TransferTransaction,
} from '@hiero-ledger/sdk';
import {
  BaseTool,
  Context,
  handleTransaction,
} from '@hashgraph/hedera-agent-kit';

import { getConfig } from '../../../config/env.js';
import {
  formatMockUsdc,
  MOCK_USDC_SYMBOL,
  usdToTokenUnits,
} from '../../../services/token-utils.js';

export const DISBURSE_GRANT_TOOL = 'disburse_grant';

const disburseGrantParameters = (_context: Context = {}) =>
  z.object({
    recipientAccountId: z.string().regex(/^0\.0\.\d+$/),
    requestedUsd: z.number().positive(),
    approvedUsd: z.number().positive(),
    tokenAmount: z.number().int().positive(),
    githubUrl: z
      .string()
      .refine(
        value =>
          value.startsWith('local://') ||
          /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(\/.*)?$/i.test(value),
        'Must be a GitHub repo URL or local:// fixture URL',
      ),
    reviewDecision: z.enum(['auto_approve', 'manual_review', 'reject']),
    reviewConfidence: z.number().min(0).max(1),
    reviewSummary: z.string().min(1),
    riskFlags: z.array(z.string()),
    grantMemo: z.string().optional(),
  });

type DisburseGrantInput = z.infer<ReturnType<typeof disburseGrantParameters>>;

const disburseGrantPrompt = (_context: Context = {}) =>
  [
    `Disburse an approved Hedera ecosystem grant in ${MOCK_USDC_SYMBOL} (HTS mock USDC).`,
    'This is the only payout path. All review metadata must be present.',
    'Use only after deterministic auto-approval checks have passed.',
  ].join(' ');

export class DisburseGrantTool extends BaseTool {
  method = DISBURSE_GRANT_TOOL;
  name = 'Disburse Grant';
  description: string;
  parameters: ReturnType<typeof disburseGrantParameters>;

  constructor(context: Context) {
    super();
    this.description = disburseGrantPrompt(context);
    this.parameters = disburseGrantParameters(context);
  }

  async normalizeParams(params: DisburseGrantInput, context: Context, _client: Client) {
    const parsed = this.parameters.parse(params);
    const config = getConfig();

    if (parsed.reviewDecision !== 'auto_approve') {
      throw new Error('Grant payout requires reviewDecision=auto_approve');
    }

    if (!context.accountId) {
      throw new Error('Treasury accountId missing from agent context');
    }

    const expectedUnits = usdToTokenUnits(parsed.approvedUsd);
    if (parsed.tokenAmount !== expectedUnits) {
      throw new Error(
        `Token amount mismatch: expected ${expectedUnits} base units for $${parsed.approvedUsd}, got ${parsed.tokenAmount}`,
      );
    }

    if (!config.MOCK_USDC_TOKEN_ID) {
      throw new Error('MOCK_USDC_TOKEN_ID is not configured. Run npm run setup:mock-usdc first.');
    }

    return {
      ...parsed,
      tokenId: config.MOCK_USDC_TOKEN_ID,
    };
  }

  async coreAction(
    normalisedParams: DisburseGrantInput & { tokenId: string },
    context: Context,
    _client: Client,
  ) {
    const treasuryAccountId = AccountId.fromString(context.accountId!);
    const recipientAccountId = AccountId.fromString(normalisedParams.recipientAccountId);
    const tokenId = TokenId.fromString(normalisedParams.tokenId);
    const amount = normalisedParams.tokenAmount;

    const transaction = new TransferTransaction()
      .addTokenTransfer(tokenId, treasuryAccountId, -amount)
      .addTokenTransfer(tokenId, recipientAccountId, amount);

    if (normalisedParams.grantMemo) {
      transaction.setTransactionMemo(normalisedParams.grantMemo.slice(0, 100));
    }

    return transaction;
  }

  async secondaryAction(transaction: TransferTransaction, client: Client, context: Context) {
    return handleTransaction(transaction, client, context);
  }

  async handleError(error: unknown, _context: Context) {
    const message = error instanceof Error ? error.message : String(error);
    const hint = message.includes('TOKEN_NOT_ASSOCIATED')
      ? ` Recipient must associate with ${MOCK_USDC_SYMBOL} first. Re-run npm run setup:mock-usdc with DEMO_RECIPIENT_ACCOUNT_ID and DEMO_RECIPIENT_PRIVATE_KEY, or associate manually.`
      : '';
    const fullMessage = `Grant disbursement failed: ${message}${hint}`;
    return { raw: { error: fullMessage }, humanMessage: fullMessage };
  }
}

const tool = (context: Context): DisburseGrantTool => new DisburseGrantTool(context);
export default tool;
