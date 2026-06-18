import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadThemePolicy, type ThemePolicy } from '../config/theme-policy.js';
import { fetchGitHubEvidence } from './github-fetcher.js';
import {
  FIXTURE_VALIDATION_TARGETS,
  classifyGrantTheme,
  type FixtureValidationExpectation,
} from './theme-classifier.js';
import type { GrantRequest, ThemeClassification } from '../types/grants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

export interface FixtureValidationResult {
  fixtureId: string;
  localUrl: string;
  expectedThemeId: string | null;
  expectedDecision: FixtureValidationExpectation['expectedDecision'];
  actualThemeId: string | null;
  noThemeMatch: boolean;
  ambiguous: boolean;
  matchedSignals: string[];
  classificationConfidence: number;
  themePass: boolean;
  note: string;
}

async function loadFixtureRequest(fixtureId: string): Promise<GrantRequest> {
  const filename =
    fixtureId === 'hedera-wallet-actions-kit'
      ? 'test-auto-approve.json'
      : fixtureId === 'hedera-grants-observability-suite'
        ? 'test-manual-review.json'
        : 'test-reject.json';

  const raw = await readFile(path.join(ROOT_DIR, 'examples', filename), 'utf8');
  return JSON.parse(raw) as GrantRequest;
}

export async function validateThemePolicyAgainstFixtures(
  policy?: ThemePolicy,
): Promise<FixtureValidationResult[]> {
  const activePolicy = policy ?? (await loadThemePolicy());

  const results: FixtureValidationResult[] = [];

  for (const target of FIXTURE_VALIDATION_TARGETS) {
    const request = await loadFixtureRequest(target.fixtureId);
    const evidence = await fetchGitHubEvidence(target.localUrl);
    const classification = classifyGrantTheme(request, evidence, activePolicy);
    const themePass = target.expectedThemeId
      ? classification.selectedThemeId === target.expectedThemeId && !classification.noThemeMatch
      : classification.noThemeMatch;

    results.push({
      fixtureId: target.fixtureId,
      localUrl: target.localUrl,
      expectedThemeId: target.expectedThemeId,
      expectedDecision: target.expectedDecision,
      actualThemeId: classification.selectedThemeId,
      noThemeMatch: classification.noThemeMatch,
      ambiguous: classification.ambiguous,
      matchedSignals: classification.matchedSignals,
      classificationConfidence: classification.classificationConfidence,
      themePass,
      note: themePass
        ? 'Theme classification matches expected fixture behavior'
        : `Expected theme ${target.expectedThemeId ?? 'no match'}, got ${classification.selectedThemeId ?? 'no match'}`,
    });
  }

  return results;
}

export function summarizeFixtureValidation(results: FixtureValidationResult[]): {
  allPassed: boolean;
  passedCount: number;
  total: number;
} {
  const passedCount = results.filter(result => result.themePass).length;
  return {
    allPassed: passedCount === results.length,
    passedCount,
    total: results.length,
  };
}

export type { ThemeClassification };
