import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  AccountId,
  Client,
  PrivateKey,
  TokenAssociateTransaction,
  TokenCreateTransaction,
  TokenMintTransaction,
  TokenSupplyType,
  TokenType,
} from '@hiero-ledger/sdk';
import dotenv from 'dotenv';

import { MOCK_USDC_DECIMALS, MOCK_USDC_SYMBOL, usdToTokenUnits } from '../services/token-utils.js';

dotenv.config();

const ARTIFACTS_DIR = path.join(process.cwd(), 'artifacts');

function createClient(network: 'testnet' | 'mainnet', accountId: string, privateKey: string) {
  const client = network === 'mainnet' ? Client.forMainnet() : Client.forTestnet();
  return client.setOperator(accountId, PrivateKey.fromStringECDSA(privateKey));
}

async function associateToken(
  client: Client,
  accountId: string,
  accountKey: PrivateKey,
  tokenId: string,
) {
  const frozenAssociate = await new TokenAssociateTransaction()
    .setAccountId(accountId)
    .setTokenIds([tokenId])
    .freezeWith(client);

  const signedAssociate = await frozenAssociate.sign(accountKey);
  const associate = await signedAssociate.execute(client);
  await associate.getReceipt(client);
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
  const recipientAccountId = process.env.DEMO_RECIPIENT_ACCOUNT_ID;
  const recipientPrivateKey = process.env.DEMO_RECIPIENT_PRIVATE_KEY;
  const mintUsd = Number(process.env.MOCK_USDC_MINT_USD ?? '1000000');

  if (!accountId || !privateKey) {
    throw new Error('ACCOUNT_ID and PRIVATE_KEY are required in .env before running setup');
  }

  const operatorKey = PrivateKey.fromStringECDSA(privateKey);
  const operatorAccountId = AccountId.fromString(accountId);
  const client = createClient(network, accountId, privateKey);

  console.log('\nGrants Sentinel — Mock USDC setup');
  console.log('==================================');
  console.log(`Network: ${network}`);
  console.log(`Treasury: ${accountId}`);

  const frozenCreate = await new TokenCreateTransaction()
    .setTokenName('Mock USDC')
    .setTokenSymbol(MOCK_USDC_SYMBOL)
    .setTokenType(TokenType.FungibleCommon)
    .setDecimals(MOCK_USDC_DECIMALS)
    .setInitialSupply(0)
    .setTreasuryAccountId(operatorAccountId)
    .setSupplyType(TokenSupplyType.Infinite)
    .setAdminKey(operatorKey.publicKey)
    .setSupplyKey(operatorKey.publicKey)
    .freezeWith(client);

  const signedCreate = await frozenCreate.sign(operatorKey);
  const tokenCreateTx = await signedCreate.execute(client);

  const createReceipt = await tokenCreateTx.getReceipt(client);
  const tokenId = createReceipt.tokenId;

  if (!tokenId) {
    throw new Error('Token creation succeeded but no token ID was returned');
  }

  const mintUnits = usdToTokenUnits(mintUsd);
  const frozenMint = await new TokenMintTransaction()
    .setTokenId(tokenId)
    .setAmount(mintUnits)
    .freezeWith(client);

  const signedMint = await frozenMint.sign(operatorKey);
  const mintTx = await signedMint.execute(client);

  await mintTx.getReceipt(client);

  console.log(`\nCreated token: ${tokenId.toString()}`);
  console.log(`Minted: ${mintUsd.toLocaleString()} ${MOCK_USDC_SYMBOL} to treasury ${accountId}`);

  if (recipientAccountId && recipientPrivateKey) {
    const recipientKey = PrivateKey.fromStringECDSA(recipientPrivateKey);
    await associateToken(client, recipientAccountId, recipientKey, tokenId.toString());
    console.log(`Associated demo recipient ${recipientAccountId} with ${MOCK_USDC_SYMBOL}`);
  } else if (recipientAccountId) {
    console.log(
      `\nNote: ${recipientAccountId} is not associated yet.`,
    );
    console.log(
      'Add DEMO_RECIPIENT_PRIVATE_KEY to .env and re-run, or associate that account manually before payouts.',
    );
  }

  await mkdir(ARTIFACTS_DIR, { recursive: true });
  const artifactPath = path.join(ARTIFACTS_DIR, 'mock-usdc.json');
  const artifact = {
    tokenId: tokenId.toString(),
    symbol: MOCK_USDC_SYMBOL,
    decimals: MOCK_USDC_DECIMALS,
    mintedDisplayAmount: mintUsd,
    mintedBaseUnits: mintUnits,
    treasuryAccountId: accountId,
    network,
    createdAt: new Date().toISOString(),
  };

  await writeFile(artifactPath, JSON.stringify(artifact, null, 2), 'utf8');
  await upsertEnvValue('MOCK_USDC_TOKEN_ID', tokenId.toString());

  console.log(`\nSaved artifact: ${artifactPath}`);
  console.log(`Updated .env with MOCK_USDC_TOKEN_ID=${tokenId.toString()}`);
  console.log('\nDemo payout rule: $1 requested = 1 mUSDC sent (6 decimal HTS token).');
}

main().catch(error => {
  console.error('\nSetup failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
