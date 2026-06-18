import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import type { GitHubEvidenceBundle, GitHubFileSnippet } from '../types/grants.js';

const TEST_REPOS_ROOT = path.join(process.cwd(), 'test-repos');
const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 50_000;
const MAX_FILE_BYTES = 12_000;

const PRIORITY_FILES = [
  'README.md',
  'package.json',
  'src/index.ts',
  'src/server.ts',
  'docs/roadmap.md',
];

function scorePath(filePath: string): number {
  const lower = filePath.toLowerCase();
  const exactIndex = PRIORITY_FILES.findIndex(
    candidate => lower === candidate.toLowerCase() || lower.endsWith(`/${candidate.toLowerCase()}`),
  );
  if (exactIndex >= 0) return 100 - exactIndex;
  if (lower.includes('readme')) return 80;
  if (lower.endsWith('.ts')) return 40;
  return 10;
}

async function walkFiles(dir: string, base = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const relative = base ? `${base}/${entry.name}` : entry.name;
    const absolute = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist'].includes(entry.name)) continue;
      files.push(...(await walkFiles(absolute, relative)));
      continue;
    }

    if (/\.(ts|md|json)$/i.test(entry.name)) {
      files.push(relative);
    }
  }

  return files;
}

export function parseLocalFixtureUrl(url: string): string | null {
  if (!url.startsWith('local://')) return null;
  const repoName = url.replace('local://', '').replace(/\/$/, '');
  if (!repoName || repoName.includes('..') || repoName.includes('/')) {
    throw new Error('Local fixture URLs must look like local://repo-name');
  }
  return repoName;
}

export async function fetchLocalFixtureEvidence(url: string): Promise<GitHubEvidenceBundle> {
  const repoName = parseLocalFixtureUrl(url);
  if (!repoName) {
    throw new Error('Invalid local fixture URL');
  }

  const repoRoot = path.join(TEST_REPOS_ROOT, repoName);
  const repoStat = await stat(repoRoot).catch(() => null);
  if (!repoStat?.isDirectory()) {
    throw new Error(`Local fixture repo not found: test-repos/${repoName}`);
  }

  const allPaths = await walkFiles(repoRoot);
  const rankedPaths = allPaths.sort((a, b) => scorePath(b) - scorePath(a)).slice(0, MAX_FILES);

  const readmePath = path.join(repoRoot, 'README.md');
  const readmeRaw = await readFile(readmePath, 'utf8').catch(() => null);
  const readme = readmeRaw?.slice(0, MAX_FILE_BYTES) ?? null;

  const files: GitHubFileSnippet[] = [];
  let totalBytes = readme?.length ?? 0;

  for (const relativePath of rankedPaths) {
    if (relativePath === 'README.md') continue;
    if (files.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) break;

    const content = (await readFile(path.join(repoRoot, relativePath), 'utf8')).slice(0, MAX_FILE_BYTES);
    const bytes = content.length;
    if (totalBytes + bytes > MAX_TOTAL_BYTES) continue;

    files.push({ path: relativePath, content, bytes });
    totalBytes += bytes;
  }

  const pkgRaw = await readFile(path.join(repoRoot, 'package.json'), 'utf8').catch(() => null);
  const pkg = pkgRaw ? (JSON.parse(pkgRaw) as { description?: string; name?: string }) : {};

  return {
    url,
    kind: 'repo',
    owner: 'local-fixtures',
    repo: repoName,
    metadata: {
      description: pkg.description ?? null,
      stars: 12,
      forks: 2,
      language: 'TypeScript',
      defaultBranch: 'main',
      updatedAt: new Date().toISOString(),
    },
    readme,
    files,
    totalBytes,
  };
}

export const LOCAL_FIXTURE_REPOS = [
  'hedera-wallet-actions-kit',
  'hedera-grants-observability-suite',
  'generic-social-growth-bot',
] as const;

export function localFixtureUrl(repoName: string): string {
  return `local://${repoName}`;
}
