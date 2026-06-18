# Test Repos For Grants Sentinel

Three public GitHub repos that exercise the full agentic loop.

| Repo | GitHub URL | Test request | Expected outcome |
| --- | --- | --- | --- |
| `hedera-wallet-actions-kit` | https://github.com/NotRithik/hedera-wallet-actions-kit | `examples/test-auto-approve.json` | `auto_approve` |
| `hedera-grants-observability-suite` | https://github.com/NotRithik/hedera-grants-observability-suite | `examples/test-manual-review.json` | `manual_review` |
| `generic-social-growth-bot` | https://github.com/NotRithik/generic-social-growth-bot | `examples/test-reject.json` | `reject` |

Local copies live under `test-repos/<name>` and can still be fetched via `local://repo-name` if needed.

## Run tests

```bash
source ~/.zshrc
npm run dev

# CLI
npm start -- --request examples/test-auto-approve.json
npm start -- --request examples/test-manual-review.json
npm start -- --request examples/test-reject.json
```

In the UI, use the **Load Test …** sample buttons or paste the GitHub URLs above.

## Theme guidance

See [docs/GRANT_THEMES.md](../docs/GRANT_THEMES.md) for how Grants Sentinel currently infers Hedera ecosystem relevance.
