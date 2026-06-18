export interface TopicMessageEnvelope {
  topicId: string;
  sequenceNumber: number;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface GrantPayoutEvent {
  recipientAccountId: string;
  tokenSymbol: string;
  amountUsd: number;
  transactionId?: string;
  githubUrl?: string;
}
