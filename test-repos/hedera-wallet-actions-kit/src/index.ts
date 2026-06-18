export { isHederaAccountId, assertHederaAccountId } from './hedera/account.js';
export { isTopicId, normalizeNetworkName } from './hedera/topic.js';

export function buildGrantMemo(applicantName: string, action: string): string {
  const safeName = applicantName.trim().slice(0, 40);
  const safeAction = action.trim().slice(0, 40);
  return `Grant:${safeName}:${safeAction}`.slice(0, 100);
}
