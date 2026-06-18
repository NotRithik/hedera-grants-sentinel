# Hedera Grants Observability Suite

**Hedera ecosystem tooling** for monitoring grant programs, HCS audit topics, and payout history. This MVP helps teams track Hedera Consensus Service messages, token metadata, and grant disbursement events from treasury workflows.

## Why it matters

Grant programs on Hedera need more than a payout button — operators need observability across HCS topics, recipient accounts, and historical disbursements. This suite is an early backend starter for that workflow.

## Current status (MVP)

Implemented today:
- Parse HCS topic messages into structured envelopes
- Summarize grant payout activity from mock audit events
- Lightweight HTTP API for grant activity summaries

Planned (requires additional funding):
- Mirror Node ingestion for live token balances
- Multi-topic dashboards
- Role-based reviewer workflows

Because the requested scope exceeds a small tooling grant, larger funding should receive **human review**.

## Quickstart

```bash
npm install
npm start
```

## API

- `GET /health`
- `GET /grants/summary`

## Hedera concepts used

- HCS topic messages
- HTS token metadata references
- Testnet grant payout audit trails

## License

Apache-2.0
