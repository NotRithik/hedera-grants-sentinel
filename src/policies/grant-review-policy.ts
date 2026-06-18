import {
  AbstractPolicy,
  PostParamsNormalizationParams,
} from '@hashgraph/hedera-agent-kit';

import { SEVERE_RISK_FLAGS } from '../types/grants.js';
import { DISBURSE_GRANT_TOOL } from '../plugins/grants/tools/disburse-grant.js';

interface NormalizedGrantParams {
  reviewDecision?: string;
  reviewConfidence?: number;
  riskFlags?: string[];
  reviewSummary?: string;
}

export class GrantReviewPolicy extends AbstractPolicy {
  name = 'Grant Review Policy';
  description = 'Blocks payouts unless structured review metadata is explicitly safe';
  relevantTools = [DISBURSE_GRANT_TOOL];

  constructor(private minConfidence: number) {
    super();
  }

  protected shouldBlockPostParamsNormalization(
    params: PostParamsNormalizationParams,
    _method: string,
  ): boolean {
    const normalized = params.normalisedParams as NormalizedGrantParams;

    if (!normalized.reviewSummary?.trim()) {
      return true;
    }

    if (normalized.reviewDecision !== 'auto_approve') {
      return true;
    }

    if (
      typeof normalized.reviewConfidence !== 'number' ||
      normalized.reviewConfidence < this.minConfidence
    ) {
      return true;
    }

    const riskFlags = (normalized.riskFlags ?? []).map(flag => flag.toLowerCase().trim());
    const severe = SEVERE_RISK_FLAGS.some(flag => riskFlags.includes(flag));
    return severe;
  }
}
