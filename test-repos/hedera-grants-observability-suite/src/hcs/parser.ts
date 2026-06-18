import type { TopicMessageEnvelope } from '../types.js';

export function parseTopicMessage(raw: string, topicId: string): TopicMessageEnvelope {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    payload = { message: raw };
  }

  return {
    topicId,
    sequenceNumber: Number(payload.sequenceNumber ?? 0),
    timestamp: String(payload.timestamp ?? new Date().toISOString()),
    payload,
  };
}
