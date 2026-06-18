# Hedera Wallet Actions Kit

**Hedera developer tooling** for wallet workflows on Testnet and Mainnet. This library helps teams validate Hedera account IDs, normalize topic IDs, and build transaction memos for wallet action automation.

## Why it matters

Hedera ecosystem builders often need lightweight helpers before wiring full Agent Kit or SDK flows. This kit focuses on the boring but critical preflight checks: account format validation, topic ID checks, network normalization, and grant-style transaction memos.

## Features

- Validate Hedera account IDs (`0.0.xxxxx`)
- Validate HCS topic IDs
- Build short transaction memos for wallet actions and grant payouts
- Normalize network names (`testnet`, `mainnet`)

## Quickstart

```bash
npm install
npm run demo
```

## Example

```typescript
import { isHederaAccountId, buildGrantMemo } from './src/index.js';

isHederaAccountId('0.0.9223678'); // true
buildGrantMemo('Demo Builder', 'wallet-action'); // "Grant:Demo Builder:wallet-action"
```

## Use case

A Hedera wallet dashboard can call these helpers before submitting transfers or topic messages, reducing invalid Testnet transactions during developer onboarding.

## License

Apache-2.0
