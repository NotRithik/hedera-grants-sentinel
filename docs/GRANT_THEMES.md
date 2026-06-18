# Grant Theme Logic

## Current behavior

Theme fit is now enforced in three stages:

1. **Deterministic classifier** in [`src/services/theme-classifier.ts`](../src/services/theme-classifier.ts)
   - Runs after evidence fetch, before LLM review
   - Scores README text, repo name, file paths, symbols, and request description against the active policy in [`data/theme-policy.json`](../data/theme-policy.json)

2. **LLM review** in [`src/services/review-llm.ts`](../src/services/review-llm.ts)
   - Receives the active program policy and classifier verdict
   - Validates or challenges the selected theme; does not invent theme fit from scratch

3. **Deterministic decision engine** in [`src/services/decision-engine.ts`](../src/services/decision-engine.ts)
   - Rejects when no allowed theme matches and `rejectIfNoThemeMatch=true`
   - Escalates ambiguous theme matches to manual review
   - Then applies confidence, amount cap, and severe risk flag rules

## Admin editing

Use the admin UI at `http://localhost:5174` (see [`docs/THEME_ADMIN.md`](./THEME_ADMIN.md)).

Policy changes persist to `data/theme-policy.json` through backend API routes.

## Allowed themes

Defined in the active policy file, seeded with:

- `developer_tooling`
- `observability_analytics`
- `ai_agents`
- `token_payments`
- `governance`

## Local test fixtures

Use repos on GitHub or local fixtures under [`test-repos/`](../test-repos/):

- https://github.com/NotRithik/hedera-wallet-actions-kit → expected auto-approve
- https://github.com/NotRithik/hedera-grants-observability-suite → expected manual review at $1200
- https://github.com/NotRithik/generic-social-growth-bot → expected reject

Validate theme classification only:

```bash
npm run validate:themes
```

Matching request payloads live in [`examples/test-*.json`](../examples/).
