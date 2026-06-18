import http from 'node:http';

import { summarizeGrantActivity } from './grants/summary.js';
import type { GrantPayoutEvent } from './types.js';

const sampleEvents: GrantPayoutEvent[] = [
  {
    recipientAccountId: '0.0.9224271',
    tokenSymbol: 'mUSDC',
    amountUsd: 150,
    githubUrl: 'https://github.com/example/hedera-wallet-actions-kit',
  },
];

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.url === '/grants/summary') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(summarizeGrantActivity(sampleEvents)));
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(4010, () => {
  console.log('Hedera Grants Observability Suite listening on :4010');
});
