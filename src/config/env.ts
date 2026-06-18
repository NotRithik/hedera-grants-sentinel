import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

const envSchema = z.object({
  ACCOUNT_ID: z.string().regex(/^0\.0\.\d+$/),
  PRIVATE_KEY: z.string().min(10),
  OPENAI_API_KEY: z.string().min(10),
  OPENAI_MODEL: z.string().min(1).default('gpt-5.4-mini'),
  HCS_AUDIT_TOPIC_ID: z.string().regex(/^0\.0\.\d+$/),
  MOCK_USDC_TOKEN_ID: z.string().regex(/^0\.0\.\d+$/),
  GRANT_AUTO_APPROVE_USD: z.coerce.number().positive().default(500),
  MIN_REVIEW_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.75),
  DEFAULT_NETWORK: z.enum(['testnet', 'mainnet']).default('testnet'),
  /** Optional — raises GitHub REST API limit from 60 to 5,000 req/hour for public repo reads. */
  GITHUB_TOKEN: z.string().min(20).optional(),
});

export type AppConfig = z.infer<typeof envSchema>;

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map(issue => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  cachedConfig = parsed.data;
  return cachedConfig;
}

export interface PublicConfig {
  accountId: string;
  hcsAuditTopicId: string;
  mockUsdcTokenId: string;
  mockUsdcSymbol: string;
  grantAutoApproveUsd: number;
  minReviewConfidence: number;
  defaultNetwork: 'testnet' | 'mainnet';
  programName?: string;
  programId?: string;
  allowedThemes?: Array<{ id: string; label: string; description: string }>;
  manualReviewDescription?: string;
}

export function getPublicConfig(): PublicConfig {
  const config = getConfig();
  return {
    accountId: config.ACCOUNT_ID,
    hcsAuditTopicId: config.HCS_AUDIT_TOPIC_ID,
    mockUsdcTokenId: config.MOCK_USDC_TOKEN_ID,
    mockUsdcSymbol: 'mUSDC',
    grantAutoApproveUsd: config.GRANT_AUTO_APPROVE_USD,
    minReviewConfidence: config.MIN_REVIEW_CONFIDENCE,
    defaultNetwork: config.DEFAULT_NETWORK,
  };
}

export async function getPublicConfigWithTheme(): Promise<PublicConfig> {
  const base = getPublicConfig();
  try {
    const { loadThemePolicy } = await import('./theme-policy.js');
    const policy = await loadThemePolicy();
    return {
      ...base,
      programName: policy.programName,
      programId: policy.programId,
      grantAutoApproveUsd: policy.autoApproveUsd,
      minReviewConfidence: policy.minApproveConfidence,
      allowedThemes: policy.allowedThemes.map(theme => ({
        id: theme.id,
        label: theme.label,
        description: theme.description,
      })),
      manualReviewDescription: policy.manualReviewDescription,
    };
  } catch {
    return base;
  }
}
