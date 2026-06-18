const ACCOUNT_ID_PATTERN = /^0\.0\.\d+$/;

export function isHederaAccountId(value: string): boolean {
  return ACCOUNT_ID_PATTERN.test(value.trim());
}

export function assertHederaAccountId(value: string, label = 'accountId'): string {
  if (!isHederaAccountId(value)) {
    throw new Error(`Invalid Hedera ${label}: ${value}`);
  }
  return value.trim();
}
