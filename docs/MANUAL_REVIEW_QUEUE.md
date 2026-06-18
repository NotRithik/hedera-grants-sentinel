# Manual Review Queue

## Purpose

When the LLM approves a submission but **Grant Amount Policy** blocks automatic payout (amount exceeds the auto-pay cap), the submission is queued for admin review. Admin approval executes payout immediately with a raised cap override.

Rejections and successful auto-payouts do not use the manual queue for soft LLM uncertainty — only cap-policy blocks at payout time.

## Flow

```mermaid
flowchart TD
  submit[Submit grant] --> llm[LLM review]
  llm -->|reject or low confidence| rejected[Rejected]
  llm -->|approve above threshold| payout[Attempt disburse_grant]
  payout -->|success| paid[Paid]
  payout -->|GrantAmountPolicy block| queue[manual_review queue]
  queue -->|admin approve| adminPay[Paid with cap override]
  queue -->|admin reject| adminReject[Rejected]
  payout -->|other policy/execution error| fail[Explicit failure]
```

## Source of truth

- Theme/policy config: [`data/theme-policy.json`](../data/theme-policy.json)
- Submission ledger: [`data/grant-submissions.json`](../data/grant-submissions.json)
- Ledger service: [`src/services/grant-ledger.ts`](../src/services/grant-ledger.ts)
- Admin actions: [`src/services/grant-admin.ts`](../src/services/grant-admin.ts)
- Payout helper: [`src/services/grant-payout.ts`](../src/services/grant-payout.ts)
- Flow orchestration: [`src/grant-flow.ts`](../src/grant-flow.ts)

## Status model

| Status | Meaning |
|---|---|
| `manual_review` | Blocked by Grant Amount Policy — waiting for admin |
| `paid` | Payout executed (auto or admin) |
| `rejected` | Rejected by engine or admin |
| `approval_failed` | Admin approved but payout failed |

## Admin API

- `GET /api/admin/grants`
- `GET /api/admin/grants/summary`
- `GET /api/admin/grants/:id`
- `POST /api/admin/grants/:id/approve`
- `POST /api/admin/grants/:id/reject`

## Public API

- `GET /api/grants/:id` — hydrate submission history in the public UI

## Local test flow

```bash
npm run dev

# 1. Auto-pay under cap ($150)
npm start -- --request examples/test-auto-approve.json

# 2. Over-cap → cap block → manual_review queue ($1200)
npm start -- --request examples/test-manual-review.json

# 3. Reject path (no Hedera relevance)
npm start -- --request examples/test-reject.json

# 4. Open admin UI http://localhost:5174 and approve/reject queued submission
```

Sub-cap submissions with passing LLM review should **not** land in manual review unless Grant Amount Policy blocks payout.
