import { randomBytes } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { executionLimiter, dailyExecutionQuotaLimiter } from '../middleware/rateLimiter.js';
import { getCompilerId } from '../services/languageRegistry.js';
import { executeCode } from '../services/execution/engine.js';
import { getCatalogUser } from './catalogRoutes.js';
import { db } from '../db/database.js';
import { getStudioChallenge } from '../services/ai/catalogLoader.js';
import { parseReviewReport } from '../services/review/isolatedVerification.js';
import {
  buildPythonReviewProgram,
  isSupportedPythonReviewScenario,
} from '../services/review/pythonHarnesses.js';

const router = Router();

const progressEventSchema = z.discriminatedUnion('event', [
  z.object({ scenarioId: z.string().max(64), event: z.literal('started') }),
  z.object({ scenarioId: z.string().max(64), event: z.literal('completed') }),
  z.object({ scenarioId: z.string().max(64), event: z.literal('hint_used') }),
  z.object({
    scenarioId: z.string().max(64),
    event: z.literal('first_bug_test_passed'),
    elapsedSeconds: z.number().int().min(0).max(604800),
  }),
]);

router.post('/progress-event', (req, res) => {
  const event = progressEventSchema.safeParse(req.body);
  if (!event.success) {
    res.status(400).json({ error: { message: 'Invalid review progress event.' } });
    return;
  }
  const studio = getStudioChallenge(event.data.scenarioId);
  if (studio?.owner !== 'review' || studio.entry.id !== event.data.scenarioId || !studio.entry.releaseBatch) {
    res.sendStatus(404);
    return;
  }
  console.info(JSON.stringify({ type: 'review_progress', ...event.data }));
  res.sendStatus(204);
});

const runReviewSchema = z.object({
  scenarioId: z.string().min(1).max(64),
  files: z
    .array(
      z.object({
        filename: z.string().min(1).max(128),
        content: z.string().max(65536),
      }),
    )
    .min(1)
    .max(10),
});

// POST /api/review/run
router.post(
  '/run',
  executionLimiter,
  dailyExecutionQuotaLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { scenarioId, files } = runReviewSchema.parse(req.body);

      const studio = getStudioChallenge(scenarioId);
      if (studio?.owner !== 'review' || studio.entry.id !== scenarioId || !isSupportedPythonReviewScenario(scenarioId)) {
        res.status(404).json({
          error: {
            code: 'UNSUPPORTED_SCENARIO',
            message: `No container harness configured for scenario '${scenarioId}'.`,
          },
        });
        return;
      }

      const paths = new Set(studio.entry.files.map(file => file.path));
      if (files.length !== paths.size || !files.every(file => paths.delete(file.filename))) {
        res.status(400).json({ error: { message: 'Submit exactly the files from this review scenario.' } });
        return;
      }
      const catalogUser = getCatalogUser(req, res);
      const clientIp = (req.ip || req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
      await db.incrementExecutionUsage(req.user?.id ?? null, clientIp);
      const sentinel = '__CODEWISE_REVIEW_' + randomBytes(16).toString('hex') + '__';
      const program = buildPythonReviewProgram(scenarioId, files).replace('___REVIEW_TEST_RESULTS___', sentinel);
      const compilerId = getCompilerId('python');
      const execResult = await executeCode('python', compilerId, program, '', true);

      const stdout = execResult.stdout || '';
      const stderr = execResult.stderr || '';

      const parsed = execResult.exitCode === 0
        ? parseReviewReport(stdout, sentinel, studio.entry.suite.tests.map(test => test.id)) : null;
      if (parsed) {
        await db.recordAiReviewRun(catalogUser, scenarioId);
        res.json({
          success: true,
          runtimeMs: execResult.runtimeMs,
          results: parsed.map((r) => ({
            ...r,
            durationMs: execResult.runtimeMs,
          })),
        });
        return;
      }

      // Syntax error or global crash before sentinel was emitted
      const errMsg = (stderr || stdout || 'Python execution failed without test output.').trim().slice(0, 1200);
      res.json({
        success: false,
        runtimeMs: execResult.runtimeMs,
        error: errMsg,
        results: [],
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
