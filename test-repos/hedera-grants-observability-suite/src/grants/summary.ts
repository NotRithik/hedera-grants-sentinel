import type { GrantPayoutEvent } from '../types.js';

export function summarizeGrantActivity(events: GrantPayoutEvent[]) {
  const totalUsd = events.reduce((sum, event) => sum + event.amountUsd, 0);
  const recipients = new Set(events.map(event => event.recipientAccountId));

  return {
    payoutCount: events.length,
    totalUsd,
    uniqueRecipients: recipients.size,
    latest: events.at(-1) ?? null,
  };
}
