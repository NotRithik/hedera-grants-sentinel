import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { getReviewPacketsDir } from '../config/data-paths.js';
import type {
  DecisionOutcome,
  GitHubEvidenceBundle,
  GrantRequest,
  ReviewResult,
  ThemeClassification,
} from '../types/grants.js';
import { describeDecision } from './decision-engine.js';

export interface ReviewPacketInput {
  request: GrantRequest;
  evidence: GitHubEvidenceBundle;
  review: ReviewResult;
  outcome: DecisionOutcome;
  themeClassification?: ThemeClassification;
}

export interface ReviewPacketPaths {
  jsonPath: string;
  markdownPath: string;
}

export function buildReviewPacketMarkdown(input: ReviewPacketInput): string {
  const { request, evidence, review, outcome, themeClassification } = input;

  return [
    '# Grants Sentinel Human Review Packet',
    '',
    `## Status: ${describeDecision(outcome.decision)}`,
    '',
    '### Applicant',
    `- Name: ${request.applicantName}`,
    `- Recipient: ${request.recipientAccountId}`,
    `- Requested: $${request.requestedUsd}`,
    `- GitHub: ${request.githubUrl}`,
    '',
    ...(themeClassification
      ? [
          '### Theme Classification',
          `- Selected theme: ${themeClassification.selectedThemeId ?? 'none'}`,
          `- No theme match: ${themeClassification.noThemeMatch}`,
          `- Ambiguous: ${themeClassification.ambiguous}`,
          `- Confidence: ${(themeClassification.classificationConfidence * 100).toFixed(1)}%`,
          `- Signals: ${themeClassification.matchedSignals.join(', ') || 'none'}`,
          '',
        ]
      : []),
    '### Submission Description',
    request.description,
    '',
    '### Review Summary',
    review.summary,
    '',
    '### Scores',
    `- Ecosystem fit: ${review.ecosystemFitScore}/10`,
    `- Code quality: ${review.codeQualityScore}/10`,
    `- Confidence: ${(review.confidence * 100).toFixed(1)}%`,
    `- Recommended USD: $${review.recommendedUsd}`,
    '',
    '### Risk Flags',
    review.riskFlags.length > 0 ? review.riskFlags.map(flag => `- ${flag}`).join('\n') : '- none',
    '',
    '### Decision Reasons',
    outcome.reasons.map(reason => `- ${reason}`).join('\n'),
    '',
    '### Reasoning',
    review.reasoning,
    '',
    '### Repository Snapshot',
    `- Stars: ${evidence.metadata.stars}`,
    `- Forks: ${evidence.metadata.forks}`,
    `- Language: ${evidence.metadata.language ?? 'unknown'}`,
    `- Updated: ${evidence.metadata.updatedAt}`,
    `- Files inspected: ${evidence.files.map(file => file.path).join(', ') || 'none'}`,
    '',
    '### Recommended Action',
    outcome.decision === 'manual_review'
      ? 'A human reviewer should inspect the GitHub evidence and approve or reject manually.'
      : 'No payout should be sent automatically.',
  ].join('\n');
}

export async function writeReviewPacket(input: ReviewPacketInput): Promise<ReviewPacketPaths> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = getReviewPacketsDir();
  await mkdir(dir, { recursive: true });

  const baseName = `${timestamp}-${input.request.applicantName.toLowerCase().replace(/\s+/g, '-')}`;
  const jsonPath = path.join(dir, `${baseName}.json`);
  const markdownPath = path.join(dir, `${baseName}.md`);

  const payload = {
    generatedAt: new Date().toISOString(),
    ...input,
  };

  await writeFile(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  await writeFile(markdownPath, buildReviewPacketMarkdown(input), 'utf8');

  return { jsonPath, markdownPath };
}
