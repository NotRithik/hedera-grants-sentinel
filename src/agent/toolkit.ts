import { AgentMode, Context } from '@hashgraph/hedera-agent-kit';
import { HederaAIToolkit } from '@hashgraph/hedera-agent-kit-ai-sdk';
import { HcsAuditTrailHook } from '@hashgraph/hedera-agent-kit/hooks';
import { RejectToolPolicy } from '@hashgraph/hedera-agent-kit/policies';
import { coreAccountPluginToolNames } from '@hashgraph/hedera-agent-kit/plugins';
import { Client } from '@hiero-ledger/sdk';

import type { AppConfig } from '../config/env.js';
import { GrantAmountPolicy } from '../policies/grant-amount-policy.js';
import { GrantReviewPolicy } from '../policies/grant-review-policy.js';
import grantsPlugin, { grantsPluginToolNames } from '../plugins/grants/index.js';

export interface ToolkitBundle {
  client: Client;
  toolkit: HederaAIToolkit;
  context: Context;
  disburseTool: ReturnType<typeof grantsPlugin.tools>[number];
}

export interface GrantToolkitOptions {
  /** When true, omit GrantAmountPolicy (admin manual approvals). */
  skipAmountCap?: boolean;
}

export function createGrantToolkit(
  config: AppConfig,
  client: Client,
  maxAutoApproveUsd = config.GRANT_AUTO_APPROVE_USD,
  options: GrantToolkitOptions = {},
): ToolkitBundle {
  const auditHook = new HcsAuditTrailHook(
    [grantsPluginToolNames.DISBURSE_GRANT_TOOL],
    config.HCS_AUDIT_TOPIC_ID,
  );

  const hooks: Context['hooks'] = [
    auditHook,
    new GrantReviewPolicy(config.MIN_REVIEW_CONFIDENCE),
    new RejectToolPolicy([coreAccountPluginToolNames.TRANSFER_HBAR_TOOL]),
  ];

  if (!options.skipAmountCap) {
    hooks.splice(1, 0, new GrantAmountPolicy(maxAutoApproveUsd));
  }

  const context: Context = {
    mode: AgentMode.AUTONOMOUS,
    accountId: config.ACCOUNT_ID,
    hooks,
  };

  const toolkit = new HederaAIToolkit({
    client,
    configuration: {
      plugins: [grantsPlugin],
      tools: [grantsPluginToolNames.DISBURSE_GRANT_TOOL],
      context,
    },
  });

  const disburseTool = grantsPlugin.tools(context)[0];

  return { client, toolkit, context, disburseTool };
}
