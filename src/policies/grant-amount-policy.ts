import {
  AbstractPolicy,
  PostParamsNormalizationParams,
} from '@hashgraph/hedera-agent-kit';

import { DISBURSE_GRANT_TOOL } from '../plugins/grants/tools/disburse-grant.js';

interface NormalizedGrantParams {
  requestedUsd?: number;
  approvedUsd?: number;
}

export class GrantAmountPolicy extends AbstractPolicy {
  name = 'Grant Amount Policy';
  description = 'Blocks payouts above the configured auto-pay USD cap';
  relevantTools = [DISBURSE_GRANT_TOOL];

  constructor(private maxAutoApproveUsd: number) {
    super();
  }

  protected shouldBlockPostParamsNormalization(
    params: PostParamsNormalizationParams,
    _method: string,
  ): boolean {
    const normalized = params.normalisedParams as NormalizedGrantParams;

    if (typeof normalized.requestedUsd !== 'number' || normalized.requestedUsd <= 0) {
      return true;
    }

    if (typeof normalized.approvedUsd !== 'number' || normalized.approvedUsd <= 0) {
      return true;
    }

    return (
      normalized.requestedUsd > this.maxAutoApproveUsd ||
      normalized.approvedUsd > this.maxAutoApproveUsd
    );
  }
}
