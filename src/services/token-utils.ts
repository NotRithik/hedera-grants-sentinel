export const MOCK_USDC_DECIMALS = 6;
export const MOCK_USDC_SYMBOL = 'mUSDC';

/** 1 USD demo dollar = 1 mUSDC = 10^6 base units */
export function usdToTokenUnits(usd: number, decimals = MOCK_USDC_DECIMALS): number {
  return Math.round(usd * 10 ** decimals);
}

export function tokenUnitsToDisplay(units: number, decimals = MOCK_USDC_DECIMALS): number {
  return units / 10 ** decimals;
}

export function formatMockUsdc(usdOrUnits: number, mode: 'usd' | 'units' = 'usd'): string {
  const amount = mode === 'usd' ? usdOrUnits : tokenUnitsToDisplay(usdOrUnits);
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${MOCK_USDC_SYMBOL}`;
}
