import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Client, PrivateKey, TopicCreateTransaction } from '@hiero-ledger/sdk';
import dotenv from 'dotenv';

dotenv.config();

const ARTIFACTS_DIR = path.join(process.cwd(), 'artifacts');

function createClient(network: 'testnet' | 'mainnet', accountId: string, privateKey: string) {
  const client = network === 'mainnet' ? Client.forMainnet() : Client.forTestnet();
  return client.setOperator(accountId, PrivateKey.fromStringECDSA(privateKey));
}

async function upsertEnvValue(key: string, value: string) {
  const envPath = path.join(process.cwd(), '.env');
  let contents = '';

  try {
    contents = await readFile(envPath, 'utf8');
  } catch {
    contents = '';
  }

  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');

  if (pattern.test(contents)) {
    contents = contents.replace(pattern, line);
  } else {
    contents = contents.trimEnd() + (contents.endsWith('\n') || contents.length === 0 ? '' : '\n') + `${line}\n`;
  }

  await writeFile(envPath, contents, 'utf8');
}

async function main() {
  const accountId = process.env.ACCOUNT_ID;
  const privateKey = process.env.PRIVATE_KEY;
  const network = (process.env.DEFAULT_NETWORK ?? 'testnet') as 'testnet' | 'mainnet';

  if (!accountId || !privateKey) {
    throw new Error('ACCOUNT_ID and PRIVATE_KEY are required in .env before running setup');
  }

  const operatorKey = PrivateKey.fromStringECDSA(privateKey);
  const client = createClient(network, accountId, privateKey);

  console.log('\nGrants Sentinel — HCS audit topic setup');
  console.log('=======================================');

  const frozenTopic = await new TopicCreateTransaction()
    .setTopicMemo('Grants Sentinel payout audit trail')
    .setAdminKey(operatorKey.publicKey)
    .setSubmitKey(operatorKey.publicKey)
    .freezeWith(client);

  const signedTopic = await frozenTopic.sign(operatorKey);
  const topicCreateTx = await signedTopic.execute(client);

  const receipt = await topicCreateTx.getReceipt(client);
  const topicId = receipt.topicId;

  if (!topicId) {
    throw new Error('Topic creation succeeded but no topic ID was returned');
  }

  await mkdir(ARTIFACTS_DIR, { recursive: true });
  const artifactPath = path.join(ARTIFACTS_DIR, 'audit-topic.json');
  await writeFile(
    artifactPath,
    JSON.stringify(
      {
        topicId: topicId.toString(),
        adminAccountId: accountId,
        network,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    'utf8',
  );

  await upsertEnvValue('HCS_AUDIT_TOPIC_ID', topicId.toString());

  console.log(`Created audit topic: ${topicId.toString()}`);
  console.log(`Treasury ${accountId} can submit audit messages to this topic`);
  console.log(`Updated .env with HCS_AUDIT_TOPIC_ID=${topicId.toString()}`);
  console.log(`Saved artifact: ${artifactPath}`);
}

main().catch(error => {
  console.error('\nSetup failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
