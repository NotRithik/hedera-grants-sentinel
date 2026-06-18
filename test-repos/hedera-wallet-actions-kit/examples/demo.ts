import { isHederaAccountId, buildGrantMemo } from '../src/index.js';
import { isTopicId, normalizeNetworkName } from '../src/hedera/topic.js';

console.log('Hedera Wallet Actions Kit demo');
console.log('Account valid:', isHederaAccountId('0.0.9223678'));
console.log('Topic valid:', isTopicId('0.0.9224288'));
console.log('Network:', normalizeNetworkName('testnet'));
console.log('Memo:', buildGrantMemo('Demo Builder', 'preflight-check'));
