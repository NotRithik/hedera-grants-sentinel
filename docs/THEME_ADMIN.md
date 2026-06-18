# Theme Admin Architecture

## Purpose

Grants Sentinel now uses a **global active grant program policy** stored in a backend JSON file. The admin UI edits that policy; the review pipeline classifies submissions deterministically before the LLM runs.

## Source of truth

- Active policy file: [`data/theme-policy.json`](../data/theme-policy.json)
- Loader/saver: [`src/config/theme-policy.ts`](../src/config/theme-policy.ts)
- Classifier: [`src/services/theme-classifier.ts`](../src/services/theme-classifier.ts)
- Validation helper: [`src/services/theme-validation.ts`](../src/services/theme-validation.ts)

Environment variables:

- `THEME_POLICY_PATH` — optional override (default `./data/theme-policy.json`)
- `THEME_POLICY_HISTORY_PATH` — optional append-only history file

Admin routes are open (demo deployment — no auth layer).

## Runtime topology

### Local dev

- Backend API: `http://localhost:3001`
- Public grant UI: `http://localhost:5173`
- Admin UI: `http://localhost:5174`

Run all three:

```bash
npm run dev
```

### Hosted target (later)

- 2 Vercel frontends (public + admin)
- 1 Railway Docker backend
- Railway persistent volume mounted at the policy data path

Secrets (`OPENAI_API_KEY`, Hedera keys) stay on Railway only.

## Review flow

1. Fetch repo evidence
2. **Deterministic theme classifier** scores README, paths, symbols, and request text
3. LLM review receives explicit theme context + classifier verdict
4. Decision engine enforces theme gates before amount/confidence rules

## Local validation

Validate fixture theme mapping without calling OpenAI:

```bash
npm run validate:themes
```

Expected fixture behavior:

| Fixture | Theme | Final outcome driver |
|---|---|---|
| `hedera-wallet-actions-kit` | `developer_tooling` | auto-approve at $150 |
| `hedera-grants-observability-suite` | `observability_analytics` | manual review at $1200 |
| `generic-social-growth-bot` | none | reject (no theme match) |

Full end-to-end review (includes LLM + optional payout):

```bash
npm start -- --request examples/test-auto-approve.json
npm start -- --request examples/test-manual-review.json
npm start -- --request examples/test-reject.json
```

## Admin UI

Open `http://localhost:5174` after `npm run dev`.

- Edit program name and theme keywords/signals
- Save to backend JSON file
- Run fixture validation before saving risky changes

## API routes

- `GET /api/theme-policy` — read active policy
- `PUT /api/admin/theme-policy` — save policy (admin auth)
- `POST /api/admin/theme-policy/validate` — classify the three fixtures

## Anti-goals

- No database in v1
- No per-request theme picker in the public UI
- No OpenAI/Hedera secrets in frontend env vars
