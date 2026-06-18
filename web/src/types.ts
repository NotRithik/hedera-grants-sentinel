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
}

export interface GrantRequest {
  applicantName: string;
  recipientAccountId: string;
  githubUrl: string;
  requestedUsd: number;
  description: string;
  grantMemo?: string;
}

export interface ReviewResult {
  summary: string;
  ecosystemFitScore: number;
  codeQualityScore: number;
  riskFlags: string[];
  confidence: number;
  recommendedUsd: number;
  decision: 'approve' | 'reject' | 'needs_review';
  reasoning: string;
  themeId?: string | null;
  themeAssessment?: string;
  themeConfidence?: number;
  themeMismatchReason?: string;
}

export interface ThemeClassification {
  selectedThemeId: string | null;
  matchedSignals: string[];
  classificationConfidence: number;
  noThemeMatch: boolean;
  ambiguous: boolean;
  themeScores: Array<{ themeId: string; score: number; signals: string[] }>;
}

export interface DecisionOutcome {
  decision: 'auto_approve' | 'manual_review' | 'reject';
  reasons: string[];
  approvedUsd: number;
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
  files: Array<{ path: string; content: string; bytes: number }>;
  totalBytes: number;
}

export interface GrantRunResult {
  request: GrantRequest;
  evidence: GitHubEvidenceBundle;
  themeClassification: ThemeClassification;
  review: ReviewResult;
  outcome: DecisionOutcome;
  publicConfig: PublicConfig;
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
  submissionId?: string;
  submissionStatus?: string;
}

export interface FlowStepUpdate {
  id: string;
  label: string;
  status: 'running' | 'done' | 'skipped' | 'error';
  message?: string;
}

export interface SampleRequest {
  id: string;
  filename: string;
  label?: string;
  request: GrantRequest;
}
