import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import {
  grantRequestSchema,
  type DecisionOutcome,
  type GrantRequest,
  type ReviewResult,
  type ThemeClassification,
} from '../types/grants.js';
import type { GrantPayoutResult } from './grant-payout.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

export const grantSubmissionStatusSchema = z.enum([
  'submitted',
  'manual_review',
  'rejected',
  'paid',
  'approval_failed',
]);

export type GrantSubmissionStatus = z.infer<typeof grantSubmissionStatusSchema>;

export const adminDecisionSchema = z.object({
  action: z.enum(['approved', 'rejected']),
  decidedBy: z.string().default('admin'),
  note: z.string().optional(),
  decidedAt: z.string(),
});

export type AdminDecision = z.infer<typeof adminDecisionSchema>;

export const grantSubmissionSchema = z.object({
  id: z.string(),
  submittedAt: z.string(),
  updatedAt: z.string(),
  status: grantSubmissionStatusSchema,
  request: grantRequestSchema,
  githubUrl: z.string(),
  themeClassification: z.custom<ThemeClassification>(),
  review: z.custom<ReviewResult>(),
  outcome: z.custom<DecisionOutcome>(),
  reviewPacketPath: z.string().optional(),
  reviewPacketId: z.string().optional(),
  adminDecision: adminDecisionSchema.optional(),
  payout: z.custom<GrantPayoutResult>().optional(),
});

export type GrantSubmission = z.infer<typeof grantSubmissionSchema>;

const grantLedgerSchema = z.object({
  submissions: z.array(grantSubmissionSchema),
});

let cachedLedger: z.infer<typeof grantLedgerSchema> | null = null;

export function getGrantLedgerPath(): string {
  const configured = process.env.GRANT_LEDGER_PATH;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(ROOT_DIR, configured);
  }
  return path.join(ROOT_DIR, 'data', 'grant-submissions.json');
}

async function saveLedger(ledger: z.infer<typeof grantLedgerSchema>): Promise<void> {
  const ledgerPath = getGrantLedgerPath();
  const validated = grantLedgerSchema.parse(ledger);
  await mkdir(path.dirname(ledgerPath), { recursive: true });
  const tempPath = `${ledgerPath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  await rename(tempPath, ledgerPath);
  cachedLedger = validated;
}

export async function loadGrantLedger(forceReload = false): Promise<z.infer<typeof grantLedgerSchema>> {
  const ledgerPath = getGrantLedgerPath();
  if (!forceReload && cachedLedger) {
    return cachedLedger;
  }

  try {
    const raw = await readFile(ledgerPath, 'utf8');
    cachedLedger = grantLedgerSchema.parse(JSON.parse(raw));
    return cachedLedger;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      cachedLedger = { submissions: [] };
      await saveLedger(cachedLedger);
      return cachedLedger;
    }
    throw error;
  }
}

function createSubmissionId(request: GrantRequest): string {
  const slug = request.applicantName.toLowerCase().replace(/\s+/g, '-').slice(0, 24);
  return `${Date.now()}-${slug}-${randomUUID().slice(0, 8)}`;
}

function statusFromOutcome(decision: DecisionOutcome['decision']): GrantSubmissionStatus {
  if (decision === 'manual_review') return 'manual_review';
  if (decision === 'reject') return 'rejected';
  return 'submitted';
}

export interface CreateSubmissionInput {
  request: GrantRequest;
  themeClassification: ThemeClassification;
  review: ReviewResult;
  outcome: DecisionOutcome;
  reviewPacketPath?: string;
  reviewPacketId?: string;
  payout?: GrantPayoutResult;
}

export async function createGrantSubmission(input: CreateSubmissionInput): Promise<GrantSubmission> {
  const ledger = await loadGrantLedger();
  const now = new Date().toISOString();
  let status = statusFromOutcome(input.outcome.decision);
  if (input.payout) {
    status = 'paid';
  }

  const submission: GrantSubmission = {
    id: createSubmissionId(input.request),
    submittedAt: now,
    updatedAt: now,
    status,
    request: input.request,
    githubUrl: input.request.githubUrl,
    themeClassification: input.themeClassification,
    review: input.review,
    outcome: input.outcome,
    reviewPacketPath: input.reviewPacketPath,
    reviewPacketId: input.reviewPacketId,
    payout: input.payout,
  };

  ledger.submissions.unshift(submission);
  await saveLedger(ledger);
  return submission;
}

export async function updateGrantSubmission(
  id: string,
  patch: Partial<GrantSubmission>,
): Promise<GrantSubmission> {
  const ledger = await loadGrantLedger(true);
  const index = ledger.submissions.findIndex(entry => entry.id === id);
  if (index < 0) {
    throw new Error(`Grant submission not found: ${id}`);
  }

  const updated: GrantSubmission = grantSubmissionSchema.parse({
    ...ledger.submissions[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  });

  ledger.submissions[index] = updated;
  await saveLedger(ledger);
  return updated;
}

export async function getGrantSubmission(id: string): Promise<GrantSubmission | null> {
  const ledger = await loadGrantLedger();
  return ledger.submissions.find(entry => entry.id === id) ?? null;
}

export async function listGrantSubmissions(status?: GrantSubmissionStatus): Promise<GrantSubmission[]> {
  const ledger = await loadGrantLedger();
  const items = ledger.submissions;
  if (!status) return items;
  return items.filter(entry => entry.status === status);
}

export function summarizeGrantSubmissions(submissions: GrantSubmission[]): Record<string, number> {
  const counts: Record<string, number> = {
    manual_review: 0,
    paid: 0,
    rejected: 0,
    approval_failed: 0,
    submitted: 0,
  };
  for (const entry of submissions) {
    counts[entry.status] = (counts[entry.status] ?? 0) + 1;
  }
  return counts;
}

export function assertCanDecide(submission: GrantSubmission): void {
  if (submission.status !== 'manual_review' && submission.status !== 'approval_failed') {
    throw new Error(
      `Submission ${submission.id} is not pending admin decision (status=${submission.status})`,
    );
  }
}
