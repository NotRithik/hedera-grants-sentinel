import { grantThemePromptBlock, loadThemePolicy, type ThemePolicy } from './theme-policy.js';

export type { ThemePolicy, GrantTheme } from './theme-policy.js';

export async function getActiveThemePolicy(): Promise<ThemePolicy> {
  return loadThemePolicy();
}

export async function buildGrantThemePromptBlock(): Promise<string> {
  const policy = await loadThemePolicy();
  return grantThemePromptBlock(policy);
}

/** @deprecated Use loadThemePolicy() — kept for backwards compatibility during migration */
export const ALLOWED_GRANT_THEMES = [] as const;

export type GrantThemeId = string;

export { grantThemePromptBlock };
