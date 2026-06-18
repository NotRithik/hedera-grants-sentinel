import { getConfig } from '../config/env.js';
import type { GitHubEvidenceBundle, GitHubFileSnippet } from '../types/grants.js';
import { fetchLocalFixtureEvidence, parseLocalFixtureUrl } from './local-fixture-fetcher.js';

const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 50_000;
const MAX_FILE_BYTES = 12_000;

const PRIORITY_FILES = [
  'README.md',
  'readme.md',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'Cargo.toml',
  'pyproject.toml',
  'go.mod',
  'src/index.ts',
  'src/main.ts',
  'index.ts',
  'main.ts',
];

interface ParsedGitHubUrl {
  owner: string;
  repo: string;
  prNumber?: number;
}

function githubHeaders(accept: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'grants-sentinel',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const token = getConfig().GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

async function parseGitHubError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) {
      return body.message;
    }
  } catch {
    // ignore JSON parse failures
  }
  return `HTTP ${response.status}`;
}

async function throwGitHubApiError(response: Response, path: string): Promise<never> {
  const detail = await parseGitHubError(response);
  const hasToken = Boolean(getConfig().GITHUB_TOKEN?.trim());

  if (response.status === 403 && detail.toLowerCase().includes('rate limit')) {
    throw new Error(
      hasToken
        ? `GitHub API rate limit exceeded for ${path}. ${detail}`
        : `GitHub API rate limit exceeded for ${path}. Add GITHUB_TOKEN to .env (see .env.example) for 5,000 req/hour.`,
    );
  }

  if (response.status === 401) {
    throw new Error(
      `GitHub API rejected GITHUB_TOKEN (401 for ${path}). Regenerate the token or check it was copied correctly.`,
    );
  }

  throw new Error(`GitHub API error ${response.status} for ${path}: ${detail}`);
}

function parseGitHubUrl(url: string): ParsedGitHubUrl {
  const parsed = new URL(url);
  if (parsed.hostname !== 'github.com') {
    throw new Error('Only public github.com URLs are supported');
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error('Invalid GitHub URL');
  }

  const [owner, repo, maybePull, prNumber] = parts;
  if (maybePull === 'pull' && prNumber) {
    return { owner, repo, prNumber: Number(prNumber) };
  }

  if (parts.length === 2) {
    return { owner, repo };
  }

  throw new Error('Only GitHub repo URLs and pull request URLs are supported');
}

async function githubGet<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: githubHeaders('application/vnd.github+json'),
  });

  if (!response.ok) {
    await throwGitHubApiError(response, path);
  }

  return response.json() as Promise<T>;
}

async function fetchRawFile(owner: string, repo: string, path: string): Promise<string | null> {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`,
    {
      headers: githubHeaders('application/vnd.github.raw'),
    },
  );

  if (!response.ok) {
    return null;
  }

  const text = await response.text();
  return text.slice(0, MAX_FILE_BYTES);
}

function scorePath(path: string): number {
  const lower = path.toLowerCase();
  const exactIndex = PRIORITY_FILES.findIndex(
    candidate => candidate.toLowerCase() === lower || lower.endsWith(`/${candidate.toLowerCase()}`),
  );
  if (exactIndex >= 0) {
    return 100 - exactIndex;
  }

  if (lower.includes('readme')) return 80;
  if (lower.endsWith('.md')) return 60;
  if (lower.endsWith('.ts') || lower.endsWith('.js')) return 40;
  if (lower.includes('test')) return 10;
  return 0;
}

async function collectCandidatePaths(
  owner: string,
  repo: string,
  prNumber?: number,
): Promise<string[]> {
  if (prNumber) {
    const files = await githubGet<Array<{ filename: string }>>(
      `/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100`,
    );
    return files.map(file => file.filename);
  }

  const contents = await githubGet<Array<{ name: string; path: string; type: string }>>(
    `/repos/${owner}/${repo}/contents`,
  );

  const paths: string[] = [];
  for (const item of contents) {
    if (item.type === 'file') {
      paths.push(item.path);
      continue;
    }

    if (item.type === 'directory' && ['src', 'lib', 'contracts', 'packages'].includes(item.name)) {
      const nested = await githubGet<Array<{ path: string; type: string }>>(
        `/repos/${owner}/${repo}/contents/${encodeURIComponent(item.path)}`,
      );
      for (const nestedItem of nested) {
        if (nestedItem.type === 'file') {
          paths.push(nestedItem.path);
        }
      }
    }
  }

  return paths;
}

export async function fetchGitHubEvidence(url: string): Promise<GitHubEvidenceBundle> {
  if (parseLocalFixtureUrl(url)) {
    return fetchLocalFixtureEvidence(url);
  }

  const parsed = parseGitHubUrl(url);
  const { owner, repo, prNumber } = parsed;

  const repoMeta = await githubGet<{
    description: string | null;
    stargazers_count: number;
    forks_count: number;
    language: string | null;
    default_branch: string;
    updated_at: string;
  }>(`/repos/${owner}/${repo}`);

  const readme = await fetchRawFile(owner, repo, 'README.md');
  const candidatePaths = await collectCandidatePaths(owner, repo, prNumber);

  const rankedPaths = [...new Set(candidatePaths)]
    .sort((a, b) => scorePath(b) - scorePath(a))
    .slice(0, MAX_FILES);

  const files: GitHubFileSnippet[] = [];
  let totalBytes = readme?.length ?? 0;

  for (const path of rankedPaths) {
    if (files.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) {
      break;
    }

    const content = await fetchRawFile(owner, repo, path);
    if (!content) {
      continue;
    }

    const bytes = content.length;
    if (totalBytes + bytes > MAX_TOTAL_BYTES) {
      continue;
    }

    files.push({ path, content, bytes });
    totalBytes += bytes;
  }

  return {
    url,
    kind: prNumber ? 'pull_request' : 'repo',
    owner,
    repo,
    prNumber,
    metadata: {
      description: repoMeta.description,
      stars: repoMeta.stargazers_count,
      forks: repoMeta.forks_count,
      language: repoMeta.language,
      defaultBranch: repoMeta.default_branch,
      updatedAt: repoMeta.updated_at,
    },
    readme,
    files,
    totalBytes,
  };
}
