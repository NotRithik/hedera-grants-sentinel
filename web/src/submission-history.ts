const STORAGE_KEY = 'grants-sentinel-submissions';

export interface StoredSubmissionEntry {
  id: string;
  applicantName: string;
  githubUrl: string;
  requestedUsd: number;
  submittedAt: string;
  decision: string;
  status: string;
}

export function loadSubmissionHistory(): StoredSubmissionEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredSubmissionEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSubmissionHistory(entries: StoredSubmissionEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 20)));
}

export function upsertSubmissionHistory(entry: StoredSubmissionEntry): StoredSubmissionEntry[] {
  const existing = loadSubmissionHistory().filter(item => item.id !== entry.id);
  const next = [entry, ...existing].slice(0, 20);
  saveSubmissionHistory(next);
  return next;
}

export function removeSubmissionFromHistory(id: string): StoredSubmissionEntry[] {
  const next = loadSubmissionHistory().filter(item => item.id !== id);
  saveSubmissionHistory(next);
  return next;
}
