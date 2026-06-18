import { openai } from '@ai-sdk/openai';
import { generateObject } from 'ai';

import type { AppConfig } from '../config/env.js';
import { findThemeById, loadThemePolicy, grantThemePromptBlock } from '../config/theme-policy.js';
import {
  llmReviewResultSchema,
  type GitHubEvidenceBundle,
  type GrantRequest,
  type ReviewResult,
  type ThemeClassification,
} from '../types/grants.js';

function buildClassifierBlock(classification: ThemeClassification): string {
  if (classification.noThemeMatch) {
    return [
      'Deterministic theme classifier verdict: NO_ALLOWED_THEME_MATCH',
      `Confidence: ${classification.classificationConfidence.toFixed(2)}`,
      classification.matchedSignals.length
        ? `Partial signals: ${classification.matchedSignals.join(', ')}`
        : 'No meaningful Hedera theme signals detected.',
      'Treat this submission as outside the active grant program scope.',
      'Add risk flag no_hedera_relevance unless you find strong contradictory evidence.',
    ].join('\n');
  }

  if (classification.ambiguous) {
    return [
      'Deterministic theme classifier verdict: AMBIGUOUS_THEME_MATCH',
      `Candidate themes: ${classification.themeScores.map(entry => `${entry.themeId}(${entry.score})`).join(', ')}`,
      `Matched signals: ${classification.matchedSignals.join(', ')}`,
      'Prefer needs_review over approve until theme fit is clarified.',
    ].join('\n');
  }

  return [
    `Deterministic theme classifier verdict: ${classification.selectedThemeId}`,
    `Confidence: ${classification.classificationConfidence.toFixed(2)}`,
    `Matched signals: ${classification.matchedSignals.join(', ')}`,
    'Validate this theme assignment against the repo evidence. Challenge it only if evidence clearly contradicts the selected theme.',
  ].join('\n');
}

function buildEvidencePrompt(
  request: GrantRequest,
  evidence: GitHubEvidenceBundle,
  classification: ThemeClassification,
  policyBlock: string,
  programName: string,
  policy: Awaited<ReturnType<typeof loadThemePolicy>>,
): string {
  const fileSummaries = evidence.files
    .map(file => `--- ${file.path} (${file.bytes} bytes) ---\n${file.content}`)
    .join('\n\n');

  const selectedTheme = classification.selectedThemeId
    ? findThemeById(policy, classification.selectedThemeId)
    : null;

  return [
    `You are reviewing a submission for the active grant program: ${programName}.`,
    'Return conservative, structured JSON only.',
    'Risk flags — use ONLY when clearly warranted:',
    '- malware: malicious code, exploits, or backdoors in the repo',
    '- credential_leak: secrets, private keys, or API tokens committed in files',
    '- empty_repo: no meaningful source code or documentation',
    '- no_hedera_relevance: repo has no meaningful Hedera connection',
    '',
    '=== ACTIVE THEME POLICY ===',
    policyBlock,
    '',
    '=== DETERMINISTIC CLASSIFIER VERDICT ===',
    buildClassifierBlock(classification),
    '',
    'Grant request:',
    JSON.stringify(
      {
        applicantName: request.applicantName,
        recipientAccountId: request.recipientAccountId,
        githubUrl: request.githubUrl,
        requestedUsd: request.requestedUsd,
        description: request.description,
      },
      null,
      2,
    ),
    '',
    'Repository metadata:',
    JSON.stringify(evidence.metadata, null, 2),
    '',
    'README:',
    evidence.readme ?? '(missing)',
    '',
    'Selected files:',
    fileSummaries || '(no files fetched)',
    '',
    'Review task:',
    '- Assess code quality, usefulness, and risk within the selected theme context (if any).',
    '- Set themeId to the classifier theme unless you have strong evidence to disagree.',
    '- If classifier says no theme match, prefer reject/needs_review and include no_hedera_relevance.',
    selectedTheme ? `- Selected theme label: ${selectedTheme.label}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function reviewGrantSubmission(
  request: GrantRequest,
  evidence: GitHubEvidenceBundle,
  config: AppConfig,
  classification: ThemeClassification,
): Promise<ReviewResult> {
  const policy = await loadThemePolicy();
  const policyBlock = grantThemePromptBlock(policy);

  const { object } = await generateObject({
    model: openai(config.OPENAI_MODEL),
    schema: llmReviewResultSchema,
    prompt: buildEvidencePrompt(
      request,
      evidence,
      classification,
      policyBlock,
      policy.programName,
      policy,
    ),
    system:
      'You are a grant reviewer for the Hedera ecosystem. The deterministic theme classifier is authoritative unless repo evidence clearly contradicts it. Be skeptical. Prefer needs_review over approve when evidence is thin. Never invent code that was not shown.',
  });

  return {
    ...object,
    themeId: classification.selectedThemeId,
    themeConfidence: classification.classificationConfidence,
  };
}
