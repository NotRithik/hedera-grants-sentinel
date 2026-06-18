import type {
  FlowStepUpdate,
  GrantRequest,
  GrantRunResult,
  PublicConfig,
  SampleRequest,
} from './types';

async function parseJson<T>(response: Response): Promise<T> {
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed (${response.status})`);
  }
  return payload as T;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const response = await fetch('/api/config');
  return parseJson<PublicConfig>(response);
}

export async function fetchGrantSubmission(id: string): Promise<{
  id: string;
  submittedAt: string;
  updatedAt: string;
  status: string;
  request: GrantRequest;
  outcome: { decision: string; reasons: string[]; approvedUsd: number };
  payout?: { displayAmount: number; tokenSymbol: string; tokenId: string };
}> {
  const response = await fetch(`/api/grants/${encodeURIComponent(id)}`);
  return parseJson(response);
}

export async function fetchSamples(): Promise<SampleRequest[]> {
  const response = await fetch('/api/samples');
  return parseJson<SampleRequest[]>(response);
}

export async function submitGrantReview(request: GrantRequest): Promise<GrantRunResult> {
  const response = await fetch('/api/grants/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return parseJson<GrantRunResult>(response);
}

export function streamGrantReview(
  request: GrantRequest,
  handlers: {
    onStep: (step: FlowStepUpdate) => void;
    onResult: (result: GrantRunResult) => void;
    onError: (message: string) => void;
  },
): () => void {
  const controller = new AbortController();

  void (async () => {
    try {
      const response = await fetch('/api/grants/review/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Stream failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          let event = 'message';
          let data = '';

          for (const line of lines) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            if (line.startsWith('data:')) data += line.slice(5).trim();
          }

          if (!data) continue;
          const parsed = JSON.parse(data);

          if (event === 'step') handlers.onStep(parsed as FlowStepUpdate);
          if (event === 'result') handlers.onResult(parsed as GrantRunResult);
          if (event === 'error') handlers.onError(parsed.message as string);
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        handlers.onError(error instanceof Error ? error.message : 'Stream failed');
      }
    }
  })();

  return () => controller.abort();
}

export function hashscanAccountUrl(network: string, accountId: string): string {
  const prefix = network === 'mainnet' ? 'mainnet' : 'testnet';
  return `https://hashscan.io/${prefix}/account/${accountId}`;
}

export function hashscanTopicUrl(network: string, topicId: string): string {
  const prefix = network === 'mainnet' ? 'mainnet' : 'testnet';
  return `https://hashscan.io/${prefix}/topic/${topicId}`;
}

export function hashscanTokenUrl(network: string, tokenId: string): string {
  const prefix = network === 'mainnet' ? 'mainnet' : 'testnet';
  return `https://hashscan.io/${prefix}/token/${tokenId}`;
}

export function hashscanTransactionUrl(network: string, transactionId: string): string | null {
  if (!transactionId) return null;
  const prefix = network === 'mainnet' ? 'mainnet' : 'testnet';
  return `https://hashscan.io/${prefix}/transaction/${encodeURIComponent(transactionId)}`;
}

export function extractTransactionId(toolResult: unknown): string | null {
  if (!toolResult || typeof toolResult !== 'object') return null;
  const raw = (toolResult as { raw?: Record<string, unknown> }).raw;
  if (!raw) return null;

  const candidates = [
    raw.transactionId,
    raw.transaction_id,
    (raw.receipt as Record<string, unknown> | undefined)?.transactionId,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.includes('@')) {
      return candidate;
    }
  }

  return null;
}
