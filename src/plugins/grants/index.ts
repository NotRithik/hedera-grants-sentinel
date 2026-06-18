import type { Context, Plugin } from '@hashgraph/hedera-agent-kit';

import disburseGrantTool, { DISBURSE_GRANT_TOOL } from './tools/disburse-grant.js';

export const grantsPlugin: Plugin = {
  name: 'grants-plugin',
  version: '1.0.0',
  description: 'Policy-governed grant disbursement for Hedera ecosystem submissions',
  tools: (context: Context) => [disburseGrantTool(context)],
};

export const grantsPluginToolNames = {
  DISBURSE_GRANT_TOOL,
} as const;

export default grantsPlugin;
