import dotenv from 'dotenv';

import { approveGrantSubmission } from '../services/grant-admin.js';
import { listGrantSubmissions } from '../services/grant-ledger.js';

dotenv.config();

async function main() {
  const id = process.argv[2];
  const pending = await listGrantSubmissions();
  const target =
    (id ? pending.find(entry => entry.id === id) : null) ??
    pending.find(entry => entry.status === 'approval_failed' || entry.status === 'manual_review');

  if (!target) {
    console.error('No pending admin submission found');
    process.exit(1);
  }

  console.log(`Approving ${target.id} (${target.request.applicantName}) status=${target.status}`);

  const result = await approveGrantSubmission(target.id, 'script test approve', 'script-test');
  const raw =
    result.payout?.toolResult &&
    typeof result.payout.toolResult === 'object' &&
    'raw' in result.payout.toolResult
      ? (result.payout.toolResult as { raw?: { transactionId?: string } }).raw
      : null;

  console.log('SUCCESS');
  console.log('status:', result.status);
  console.log('paid:', result.payout?.displayAmount, result.payout?.tokenSymbol);
  console.log('tx:', raw?.transactionId ?? 'n/a');
}

main().catch(error => {
  console.error('FAILED:', error instanceof Error ? error.message : error);
  process.exit(1);
});
