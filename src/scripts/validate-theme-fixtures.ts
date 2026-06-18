import { validateThemePolicyAgainstFixtures, summarizeFixtureValidation } from '../services/theme-validation.js';

async function main() {
  const results = await validateThemePolicyAgainstFixtures();
  const summary = summarizeFixtureValidation(results);

  for (const result of results) {
    const status = result.themePass ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${result.fixtureId}`);
    console.log(`  expected theme: ${result.expectedThemeId ?? 'none'}`);
    console.log(`  actual theme:   ${result.actualThemeId ?? 'none'}`);
    console.log(`  signals:        ${result.matchedSignals.join(', ') || 'none'}`);
    console.log(`  note:           ${result.note}`);
  }

  console.log('');
  console.log(`Summary: ${summary.passedCount}/${summary.total} fixture theme checks passed.`);

  if (!summary.allPassed) {
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
