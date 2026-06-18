import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';

import { getExamplesDir, getReviewPacketsDir } from './config/data-paths.js';
import { getPublicConfigWithTheme } from './config/env.js';
import {
  loadThemePolicy,
  saveThemePolicy,
  themePolicySchema,
} from './config/theme-policy.js';
import { runGrantFlow } from './grant-flow.js';
import {
  summarizeFixtureValidation,
  validateThemePolicyAgainstFixtures,
} from './services/theme-validation.js';
import {
  getGrantSubmission,
  listGrantSubmissions,
  summarizeGrantSubmissions,
} from './services/grant-ledger.js';
import { approveGrantSubmission, rejectGrantSubmission } from './services/grant-admin.js';
import { grantRequestSchema } from './types/grants.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const REVIEW_PACKETS_DIR = getReviewPacketsDir();
const WEB_DIST = path.join(ROOT_DIR, 'web', 'dist');
const SERVE_WEB = process.env.SERVE_WEB !== 'false';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'grants-sentinel' });
});

app.get('/api/config', async (_req, res) => {
  try {
    res.json(await getPublicConfigWithTheme());
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load config',
    });
  }
});

app.get('/api/theme-policy', async (_req, res) => {
  try {
    const policy = await loadThemePolicy();
    res.json(policy);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load theme policy',
    });
  }
});

app.put('/api/admin/theme-policy', async (req, res) => {
  try {
    const parsed = themePolicySchema.parse(req.body);
    const updatedByLabel =
      typeof req.body?.updatedByLabel === 'string' ? req.body.updatedByLabel : 'admin-ui';
    const saved = await saveThemePolicy(parsed, updatedByLabel);
    res.json(saved);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to save theme policy',
    });
  }
});

app.post('/api/admin/theme-policy/validate', async (req, res) => {
  try {
    const policy = req.body?.policy ? themePolicySchema.parse(req.body.policy) : await loadThemePolicy();
    const results = await validateThemePolicyAgainstFixtures(policy);
    const summary = summarizeFixtureValidation(results);
    res.json({ summary, results });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to validate theme policy',
    });
  }
});

app.get('/api/admin/grants/summary', async (_req, res) => {
  try {
    const submissions = await listGrantSubmissions();
    res.json({ counts: summarizeGrantSubmissions(submissions), total: submissions.length });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to summarize grants',
    });
  }
});

app.get('/api/admin/grants', async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const submissions = await listGrantSubmissions(
      status as Parameters<typeof listGrantSubmissions>[0],
    );
    res.json(submissions);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to list grants',
    });
  }
});

app.get('/api/admin/grants/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const submission = await getGrantSubmission(id);
    if (!submission) {
      res.status(404).json({ error: 'Grant submission not found' });
      return;
    }
    res.json(submission);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load grant submission',
    });
  }
});

app.post('/api/admin/grants/:id/approve', async (req, res) => {
  try {
    const id = String(req.params.id);
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const decidedBy = typeof req.body?.decidedBy === 'string' ? req.body.decidedBy : 'admin-ui';
    const submission = await approveGrantSubmission(id, note, decidedBy);
    res.json(submission);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to approve grant submission',
    });
  }
});

app.post('/api/admin/grants/:id/reject', async (req, res) => {
  try {
    const id = String(req.params.id);
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const decidedBy = typeof req.body?.decidedBy === 'string' ? req.body.decidedBy : 'admin-ui';
    const submission = await rejectGrantSubmission(id, note, decidedBy);
    res.json(submission);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to reject grant submission',
    });
  }
});

app.get('/api/samples', async (_req, res) => {
  try {
    const samplesDir = getExamplesDir();
    const files = [
      { filename: 'test-auto-approve.json', label: 'Test auto-approve' },
      { filename: 'test-manual-review.json', label: 'Test manual review' },
      { filename: 'test-reject.json', label: 'Test reject' },
    ];
    const samples = await Promise.all(
      files.map(async ({ filename, label }) => {
        const content = await readFile(path.join(samplesDir, filename), 'utf8');
        return {
          id: filename.replace('.json', ''),
          filename,
          label,
          request: JSON.parse(content),
        };
      }),
    );
    res.json(samples);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load samples',
    });
  }
});

app.get('/api/review-packets', async (_req, res) => {
  try {
    const entries = await readdir(REVIEW_PACKETS_DIR).catch(() => [] as string[]);
    const markdownFiles = entries.filter(name => name.endsWith('.md')).sort().reverse();
    res.json(
      markdownFiles.slice(0, 20).map(name => ({
        id: name.replace('.md', ''),
        filename: name,
      })),
    );
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to list review packets',
    });
  }
});

app.get('/api/review-packets/:id', async (req, res) => {
  try {
    const safeId = path.basename(req.params.id);
    const markdownPath = path.join(REVIEW_PACKETS_DIR, `${safeId}.md`);
    const jsonPath = path.join(REVIEW_PACKETS_DIR, `${safeId}.json`);
    const [markdown, jsonRaw] = await Promise.all([
      readFile(markdownPath, 'utf8'),
      readFile(jsonPath, 'utf8').catch(() => null),
    ]);
    res.json({
      id: safeId,
      markdown,
      payload: jsonRaw ? JSON.parse(jsonRaw) : null,
    });
  } catch {
    res.status(404).json({ error: 'Review packet not found' });
  }
});

app.get('/api/grants/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const submission = await getGrantSubmission(id);
    if (!submission) {
      res.status(404).json({ error: 'Grant submission not found' });
      return;
    }
    res.json({
      id: submission.id,
      submittedAt: submission.submittedAt,
      updatedAt: submission.updatedAt,
      status: submission.status,
      request: submission.request,
      outcome: submission.outcome,
      payout: submission.payout
        ? {
            displayAmount: submission.payout.displayAmount,
            tokenSymbol: submission.payout.tokenSymbol,
            tokenId: submission.payout.tokenId,
          }
        : undefined,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load grant submission',
    });
  }
});

app.post('/api/grants/review', async (req, res) => {
  try {
    const request = grantRequestSchema.parse(req.body);
    const result = await runGrantFlow(request);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Grant review failed',
    });
  }
});

app.post('/api/grants/review/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const request = grantRequestSchema.parse(req.body);
    const result = await runGrantFlow(request, {
      onStep: step => send('step', step),
    });
    send('result', result);
    res.end();
  } catch (error) {
    send('error', {
      message: error instanceof Error ? error.message : 'Grant review failed',
    });
    res.end();
  }
});

if (SERVE_WEB) {
  app.use(express.static(WEB_DIST));

  app.get('*', (_req, res) => {
    res.sendFile(path.join(WEB_DIST, 'index.html'), error => {
      if (error) {
        res.status(404).json({
          error: 'Frontend not built. Run npm run build:web or npm run dev:web',
        });
      }
    });
  });
}

const port = Number(process.env.PORT ?? 3001);

app.listen(port, () => {
  console.log(`Grants Sentinel API running on http://localhost:${port}`);
});
