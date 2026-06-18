# Grants Sentinel

Policy-governed Hedera grant treasury. Submissions come in as GitHub repo URLs. The app reviews the repo, applies rules, and pays approved grants in mock USDC on testnet. Payouts only go through one Agent Kit tool, guarded by custom policies and HCS audit logging.

**Live demo:** https://hdra-grants-web.vercel.app

**Admin dashboard:** https://hdra-grants-admin.vercel.app (source in [hedera-grants-sentinel-admin](https://github.com/NotRithik/hedera-grants-sentinel-admin))

## What it does

1. Fetch public GitHub evidence from a repo or PR URL
2. Run a structured LLM review (advisory only)
3. Apply deterministic approve / reject / manual review rules
4. Pay auto-approved grants through `disburse_grant` (HTS mock USDC)
5. Log successful payouts to HCS

The LLM does not pick tools or sign transactions. Agent Kit policies enforce what can execute on chain.

## Quick start

### Prerequisites

- Node.js 20+
- Hedera testnet treasury account ([portal.hedera.com](https://portal.hedera.com/))
- Second testnet account as a demo grant recipient
- OpenAI API key

### Install

```bash
git clone https://github.com/NotRithik/hedera-grants-sentinel.git
cd hedera-grants-sentinel
npm install
npm --prefix web install
cp .env.example .env
```

Fill `.env` with your treasury `ACCOUNT_ID`, `PRIVATE_KEY`, and `OPENAI_API_KEY`. See `.env.example` for the full list.

### One-time Hedera setup

```bash
npm run setup:audit-topic
npm run setup:mock-usdc
```

These create an HCS audit topic and a testnet mock USDC token ($1 requested = 1 mUSDC). Set `DEMO_RECIPIENT_ACCOUNT_ID` and `DEMO_RECIPIENT_PRIVATE_KEY` in `.env` before mock USDC setup so the demo recipient gets associated with the token.

### Run locally

```bash
npm run dev
```

Public UI: http://localhost:5173

For the admin queue UI, clone and run the sibling repo: [hedera-grants-sentinel-admin](https://github.com/NotRithik/hedera-grants-sentinel-admin)

### CLI

```bash
npm start -- --request examples/sample-request.json
npm start -- --request examples/sample-request-large.json
```

## Demo flow

**Small grant (auto-pay):** Load the small sample in the UI, set your recipient account ID, run review. Should auto-approve and send mUSDC.

**Large grant (policy cap):** Load the large sample. Review passes but amount exceeds the auto-pay cap, so it queues for admin review with no payout.

## Agent Kit integration

Built on `@hashgraph/hedera-agent-kit` v4 in AUTONOMOUS mode:

- Custom plugin: `disburse_grant` (only payout path)
- Custom policies: amount cap, review metadata checks
- `RejectToolPolicy` on core transfer tools
- `HcsAuditTrailHook` for audit trail

Feedback filed while building: https://github.com/hashgraph/hedera-agent-kit-js/issues/936

## Related repo

Admin dashboard (manual review queue, approve/reject): https://github.com/NotRithik/hedera-grants-sentinel-admin

## License

Apache-2.0
