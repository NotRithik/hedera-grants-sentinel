import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

export const grantThemeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  keywords: z.array(z.string()),
  repoSignals: z.array(z.string()),
  examples: z.array(z.string()).default([]),
});

export const themePolicySchema = z.object({
  programId: z.string().min(1),
  programName: z.string().min(1),
  status: z.enum(['active', 'paused']),
  autoApproveUsd: z.number().positive().default(500),
  minApproveConfidence: z.number().min(0).max(1).default(0.75),
  manualReviewOverCap: z.boolean().default(true),
  manualReviewDescription: z
    .string()
    .default('Requests above the auto-approval cap require admin review before payout.'),
  allowedThemes: z.array(grantThemeSchema).length(2),
  rejectIfNoThemeMatch: z.boolean().default(true),
  manualReviewThemes: z.array(z.string()).default([]),
  updatedAt: z.string(),
  updatedByLabel: z.string().default('system'),
});

export type GrantTheme = z.infer<typeof grantThemeSchema>;
export type ThemePolicy = z.infer<typeof themePolicySchema>;

let cachedPolicy: ThemePolicy | null = null;
let cachedPath: string | null = null;

export function getThemePolicyPath(): string {
  const configured = process.env.THEME_POLICY_PATH;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(ROOT_DIR, configured);
  }
  return path.join(ROOT_DIR, 'data', 'theme-policy.json');
}

export function getThemeHistoryPath(): string {
  const configured = process.env.THEME_POLICY_HISTORY_PATH;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(ROOT_DIR, configured);
  }
  return path.join(ROOT_DIR, 'data', 'theme-policy.history.jsonl');
}

export async function loadThemePolicy(forceReload = false): Promise<ThemePolicy> {
  const policyPath = getThemePolicyPath();
  if (!forceReload && cachedPolicy && cachedPath === policyPath) {
    return cachedPolicy;
  }

  const raw = await readFile(policyPath, 'utf8');
  const parsed = themePolicySchema.parse(JSON.parse(raw));
  cachedPolicy = parsed;
  cachedPath = policyPath;
  return parsed;
}

export function grantThemePromptBlock(policy: ThemePolicy): string {
  const lines = policy.allowedThemes.map(
    theme => `- ${theme.id}: ${theme.label} — ${theme.description}`,
  );
  return [
    `Active grant program: ${policy.programName} (${policy.programId})`,
    'Allowed Hedera ecosystem grant themes:',
    ...lines,
    policy.rejectIfNoThemeMatch
      ? 'If the repo does not fit any allowed theme, add risk flag no_hedera_relevance.'
      : 'If the repo does not fit any allowed theme, flag for human review.',
  ].join('\n');
}

async function appendHistory(entry: Record<string, unknown>): Promise<void> {
  const historyPath = getThemeHistoryPath();
  await mkdir(path.dirname(historyPath), { recursive: true });
  await writeFile(historyPath, `${JSON.stringify(entry)}\n`, { flag: 'a' });
}

export async function saveThemePolicy(
  nextPolicy: ThemePolicy,
  updatedByLabel = 'admin',
): Promise<ThemePolicy> {
  const policyPath = getThemePolicyPath();
  const validated = themePolicySchema.parse({
    ...nextPolicy,
    updatedAt: new Date().toISOString(),
    updatedByLabel,
  });

  await mkdir(path.dirname(policyPath), { recursive: true });

  const tempPath = `${policyPath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  await rename(tempPath, policyPath);

  cachedPolicy = validated;
  cachedPath = policyPath;

  await appendHistory({
    updatedAt: validated.updatedAt,
    updatedByLabel: validated.updatedByLabel,
    programId: validated.programId,
    themeIds: validated.allowedThemes.map(theme => theme.id),
  });

  return validated;
}

export function findThemeById(policy: ThemePolicy, themeId: string): GrantTheme | undefined {
  return policy.allowedThemes.find(theme => theme.id === themeId);
}
