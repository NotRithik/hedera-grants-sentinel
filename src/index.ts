import { readFile } from 'node:fs/promises';
import path from 'node:path';

import dotenv from 'dotenv';

import { runGrantFlow } from './grant-flow.js';
import { grantRequestSchema } from './types/grants.js';

dotenv.config();

function parseArgs(argv: string[]): { requestPath: string } {
  const requestFlagIndex = argv.findIndex(arg => arg === '--request' || arg === '-r');
  const requestPath =
    requestFlagIndex >= 0 ? argv[requestFlagIndex + 1] : 'examples/sample-request.json';

  if (!requestPath) {
    throw new Error('Missing --request path');
  }

  return { requestPath };
}

async function loadGrantRequest(requestPath: string) {
  const absolutePath = path.resolve(process.cwd(), requestPath);
  const raw = await readFile(absolutePath, 'utf8');
  return grantRequestSchema.parse(JSON.parse(raw));
}

async function main() {
  const { requestPath } = parseArgs(process.argv.slice(2));
  const request = await loadGrantRequest(requestPath);

  console.log('\nGrants Sentinel');
  console.log('================');
  console.log(`Applicant: ${request.applicantName}`);
  console.log(`GitHub: ${request.githubUrl}`);
  console.log(`Requested: $${request.requestedUsd}\n`);

  const result = await runGrantFlow(request, {
    onStep: step => {
      const prefix =
        step.status === 'running'
          ? '...'
          : step.status === 'done'
            ? ' OK'
            : step.status === 'skipped'
              ? 'SKIP'
              : ' ERR';
      console.log(`[${prefix}] ${step.label}${step.message ? `: ${step.message}` : ''}`);
    },
  });

  if (result.payout) {
    console.log('\nPayout result:');
    console.log(JSON.stringify(result.payout.toolResult, null, 2));
  }

  if (result.reviewPacketPath) {
    console.log(`\nReview packet: ${result.reviewPacketPath}`);
  }

  console.log(`\nFinal decision: ${result.outcome.decision}`);
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch(error => {
    console.error('\nFatal error:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
