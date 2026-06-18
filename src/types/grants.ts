import { z } from 'zod';

export const SEVERE_RISK_FLAGS = [
  'malware',
  'credential_leak',
  'empty_repo',
  'no_hedera_relevance',
] as const;

export type SevereRiskFlag = (typeof SEVERE_RISK_FLAGS)[number];

export const grantRequestSchema = z.object({
  applicantName: z.string().min(1),
  recipientAccountId: z.string().regex(/^0\.0\.\d+$/, 'Must be a valid Hedera account ID'),
  githubUrl: z
    .string()
    .refine(
      value => value.startsWith('local://') || /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(\/.*)?$/i.test(value),
      'Must be a GitHub repo URL or local:// fixture URL',
    ),
  requestedUsd: z.number().positive(),
  description: z.string().min(10),
  grantMemo: z.string().optional(),
});

export type GrantRequest = z.infer<typeof grantRequestSchema>;

export const llmReviewResultSchema = z.object({
  summary: z.string(),
  ecosystemFitScore: z.number().min(0).max(10),
  codeQualityScore: z.number().min(0).max(10),
  riskFlags: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  recommendedUsd: z.number().nonnegative(),
  decision: z.enum(['approve', 'reject', 'needs_review']),
  reasoning: z.string(),
});

export type LlmReviewResult = z.infer<typeof llmReviewResultSchema>;

export const reviewResultSchema = llmReviewResultSchema.extend({
  themeId: z.string().nullable().optional(),
  themeAssessment: z.string().optional(),
  themeConfidence: z.number().min(0).max(1).optional(),
  themeMismatchReason: z.string().optional(),
});

export type ReviewResult = z.infer<typeof reviewResultSchema>;

export interface ThemeClassification {
  selectedThemeId: string | null;
  matchedSignals: string[];
  classificationConfidence: number;
  noThemeMatch: boolean;
  ambiguous: boolean;
  themeScores: Array<{ themeId: string; score: number; signals: string[] }>;
}

export const finalDecisionSchema = z.enum(['auto_approve', 'manual_review', 'reject']);
export type FinalDecision = z.infer<typeof finalDecisionSchema>;

export interface DecisionOutcome {
  decision: FinalDecision;
  reasons: string[];
  approvedUsd: number;
}

export interface GitHubFileSnippet {
  path: string;
  content: string;
  bytes: number;
}

export interface GitHubEvidenceBundle {
  url: string;
  kind: 'repo' | 'pull_request';
  owner: string;
  repo: string;
  prNumber?: number;
  metadata: {
    description: string | null;
    stars: number;
    forks: number;
    language: string | null;
    defaultBranch: string;
    updatedAt: string;
  };
  readme: string | null;
  files: GitHubFileSnippet[];
  totalBytes: number;
}

export interface DisburseGrantParams {
  recipientAccountId: string;
  requestedUsd: number;
  approvedUsd: number;
  tokenAmount: number;
  githubUrl: string;
  reviewDecision: FinalDecision;
  reviewConfidence: number;
  reviewSummary: string;
  riskFlags: string[];
  grantMemo?: string;
}

export interface PublicConfigSnapshot {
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
}

export interface GrantRunResult {
  request: GrantRequest;
  evidence: GitHubEvidenceBundle;
  themeClassification: ThemeClassification;
  review: ReviewResult;
  outcome: DecisionOutcome;
  publicConfig: PublicConfigSnapshot;
  submissionId?: string;
  submissionStatus?: string;
  payout?: {
    tokenAmount: number;
    displayAmount: number;
    tokenSymbol: string;
    tokenId: string;
    toolResult: unknown;
  };
  reviewPacketPath?: string;
  reviewPacketId?: string;
  reviewPacketMarkdown?: string;
}
