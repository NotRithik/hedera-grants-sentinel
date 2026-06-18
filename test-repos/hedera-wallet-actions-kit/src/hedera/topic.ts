const TOPIC_ID_PATTERN = /^0\.0\.\d+$/;

export function isTopicId(value: string): boolean {
  return TOPIC_ID_PATTERN.test(value.trim());
}

export function normalizeNetworkName(network: string): 'testnet' | 'mainnet' {
  const normalized = network.trim().toLowerCase();
  if (normalized === 'mainnet') return 'mainnet';
  return 'testnet';
}
