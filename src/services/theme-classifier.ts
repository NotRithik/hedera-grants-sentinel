import type { ThemePolicy } from '../config/theme-policy.js';
import type { GitHubEvidenceBundle, GrantRequest } from '../types/grants.js';

export interface ThemeClassification {
  selectedThemeId: string | null;
  matchedSignals: string[];
  classificationConfidence: number;
  noThemeMatch: boolean;
  ambiguous: boolean;
  themeScores: Array<{ themeId: string; score: number; signals: string[] }>;
}

const HEDERA_MARKERS = [
  'hedera',
  'hcs',
  'hts',
  'hashgraph',
  'testnet',
  'mainnet',
  '0.0.',
  'consensus service',
  'mirror node',
];

const NON_HEDERA_MARKERS = [
  'social post',
  'engagement metrics',
  'growth campaign',
  'creator workflow',
  'not blockchain',
  'generic creator',
  'schedule post',
  'twitter',
  'instagram',
];

function normalizeText(value: string): string {
  return value.toLowerCase();
}

function buildCorpus(request: GrantRequest, evidence: GitHubEvidenceBundle): string {
  const parts = [
    evidence.repo,
    evidence.owner,
    request.description,
    evidence.metadata.description ?? '',
    evidence.readme ?? '',
    ...evidence.files.map(file => `${file.path}\n${file.content}`),
  ];
  return normalizeText(parts.join('\n'));
}

function scoreTheme(
  theme: ThemePolicy['allowedThemes'][number],
  corpus: string,
  repoName: string,
): { score: number; signals: string[] } {
  const signals: string[] = [];
  let score = 0;

  for (const keyword of theme.keywords) {
    const needle = normalizeText(keyword);
    if (corpus.includes(needle)) {
      score += needle.length >= 12 ? 3 : 2;
      signals.push(`keyword:${keyword}`);
    }
  }

  for (const signal of theme.repoSignals) {
    const needle = normalizeText(signal);
    if (corpus.includes(needle) || normalizeText(repoName).includes(needle)) {
      score += signal.includes('/') || signal.includes('.') ? 4 : 3;
      signals.push(`signal:${signal}`);
    }
  }

  for (const example of theme.examples) {
    if (normalizeText(repoName).includes(normalizeText(example))) {
      score += 8;
      signals.push(`example:${example}`);
    }
  }

  return { score, signals: [...new Set(signals)] };
}

export function classifyGrantTheme(
  request: GrantRequest,
  evidence: GitHubEvidenceBundle,
  policy: ThemePolicy,
): ThemeClassification {
  const corpus = buildCorpus(request, evidence);
  const repoName = evidence.repo;

  const hasHederaMarker = HEDERA_MARKERS.some(marker => corpus.includes(marker));
  const hasNonHederaMarker = NON_HEDERA_MARKERS.some(marker => corpus.includes(marker));

  const themeScores = policy.allowedThemes
    .map(theme => {
      const result = scoreTheme(theme, corpus, repoName);
      return { themeId: theme.id, score: result.score, signals: result.signals };
    })
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (themeScores.length === 0) {
    const noMatchBecauseNonHedera = hasNonHederaMarker && !hasHederaMarker;
    return {
      selectedThemeId: null,
      matchedSignals: noMatchBecauseNonHedera ? ['non_hedera:creator/social tooling'] : [],
      classificationConfidence: noMatchBecauseNonHedera ? 0.95 : 0.2,
      noThemeMatch: true,
      ambiguous: false,
      themeScores,
    };
  }

  const top = themeScores[0];
  const runnerUp = themeScores[1];
  const ambiguous =
    !!runnerUp &&
    runnerUp.score >= top.score * 0.75 &&
    top.score - runnerUp.score <= 3;

  const minScore = 4;
  if (top.score < minScore) {
    return {
      selectedThemeId: null,
      matchedSignals: top.signals,
      classificationConfidence: Math.min(0.4, top.score / 10),
      noThemeMatch: true,
      ambiguous: false,
      themeScores,
    };
  }

  if (hasNonHederaMarker && !hasHederaMarker) {
    return {
      selectedThemeId: null,
      matchedSignals: ['non_hedera:creator/social tooling', ...top.signals],
      classificationConfidence: 0.9,
      noThemeMatch: true,
      ambiguous: false,
      themeScores,
    };
  }

  const confidence = Math.min(0.99, 0.45 + top.score / 20);

  return {
    selectedThemeId: ambiguous ? null : top.themeId,
    matchedSignals: top.signals,
    classificationConfidence: ambiguous ? Math.min(confidence, 0.6) : confidence,
    noThemeMatch: ambiguous ? false : false,
    ambiguous,
    themeScores,
  };
}

export interface FixtureValidationExpectation {
  fixtureId: string;
  localUrl: string;
  expectedThemeId: string | null;
  expectedDecision: 'auto_approve' | 'manual_review' | 'reject';
}

export const FIXTURE_VALIDATION_TARGETS: FixtureValidationExpectation[] = [
  {
    fixtureId: 'hedera-wallet-actions-kit',
    localUrl: 'local://hedera-wallet-actions-kit',
    expectedThemeId: 'developer_tooling',
    expectedDecision: 'auto_approve',
  },
  {
    fixtureId: 'hedera-grants-observability-suite',
    localUrl: 'local://hedera-grants-observability-suite',
    expectedThemeId: 'observability_analytics',
    expectedDecision: 'manual_review',
  },
  {
    fixtureId: 'generic-social-growth-bot',
    localUrl: 'local://generic-social-growth-bot',
    expectedThemeId: null,
    expectedDecision: 'reject',
  },
];
