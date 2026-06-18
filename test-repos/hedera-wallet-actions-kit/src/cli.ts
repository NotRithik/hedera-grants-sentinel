import { assertHederaAccountId } from './hedera/account.js';
import { isTopicId, normalizeNetworkName } from './hedera/topic.js';
import { buildGrantMemo } from './index.js';

const [accountId, topicId, network, applicant, action] = process.argv.slice(2);

if (!accountId || !topicId) {
  console.error('Usage: cli <accountId> <topicId> [network] [applicant] [action]');
  process.exit(1);
}

assertHederaAccountId(accountId);
if (!isTopicId(topicId)) {
  throw new Error(`Invalid topic ID: ${topicId}`);
}

console.log(
  JSON.stringify(
    {
      accountId,
      topicId,
      network: normalizeNetworkName(network ?? 'testnet'),
      memo: buildGrantMemo(applicant ?? 'Anonymous', action ?? 'wallet-action'),
    },
    null,
    2,
  ),
);
