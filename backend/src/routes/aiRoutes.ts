import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { CONSTITUTION_VERSION, MODE_CREDIT_COSTS } from '../ai/constitution.js';
import { aiConcurrencyLimiter, aiMinuteLimiter } from '../middleware/rateLimiter.js';
import { getCatalogUser } from './catalogRoutes.js';
import { executeAiRequest, getCreditLimitForFacts } from '../services/ai/pipeline.js';
import { defaultModelRouter } from '../services/ai/providers/router.js';
import { currentBillingPeriodStart, getAiRepository } from '../services/ai/repository.js';
import { loadServerFacts } from '../services/ai/serverFacts.js';
import { makeCanaryToken, runOutputGate } from '../services/ai/gates.js';
import { getStudioChallenge, masteryPatternTerms } from '../services/ai/catalogLoader.js';
import { studioFileSchema } from '../services/ai/studioEdits.js';
import { db } from '../db/database.js';
import type { AiMode, HintLevel } from '../services/ai/types.js';

const router = Router();

const VALID_MODES = new Set<AiMode>([
  'learn',
  'fix',
  'explain_trace',
  'find_bug',
  'repo_fix',
  'mastery',
  'role_specific',
  'editor',
  'placement_practice',
  'debrief',
  'concept',
  'site_help',
]);

const aiRequestSchema = z.object({
  prompt: z.string().min(1, 'Prompt cannot be empty').max(4096, 'Prompt exceeds 4KB limit'),
  problemId: z.string().max(120).optional(),
  contestId: z.string().max(120).optional(),
  roundId: z.string().max(120).optional(),
  assessmentId: z.string().max(120).optional(),
  gradeReceipt: z.string().max(2048).optional(),
  requestedHintLevel: z.number().int().min(0).max(4).optional(),
  confirmAssistedReveal: z.boolean().optional(),
  studioTask: z.enum(['clue', 'hint', 'drill', 'benchmark', 'patch']).optional(),
  drillLine: z.number().int().positive().max(500).optional(),
  files: z.array(studioFileSchema).max(12).optional(),
  code: z.string().max(24576, 'Code context exceeds 24KB limit').optional(),
  language: z.string().max(40).optional(),
  logs: z.string().max(8192, 'Logs exceed 8KB limit').optional(),
  failureSignature: z.string().max(512).optional(),
  repoSlices: z.string().max(24576).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4096),
      }),
    )
    .max(8)
    .optional(),
});

router.post('/mastery/:problemId/diagnosis', aiMinuteLimiter, async (req, res, next) => {
  try {
    const studio = getStudioChallenge(req.params.problemId);
    if (studio?.owner !== 'mastery') {
      res.status(404).json({ error: { message: 'Mastery problem not found.' } });
      return;
    }
    const { pattern } = z.object({ pattern: z.string().min(1).max(80) }).parse(req.body);
    const catalogUserId = getCatalogUser(req, res);
    const diagnosed = pattern === studio.entry.pattern;
    if (diagnosed) await db.recordAiMasteryDiagnosis(catalogUserId, studio.entry.id);
    res.json({ diagnosed });
  } catch (error) {
    next(error);
  }
});

router.post('/review/:problemId/run', aiMinuteLimiter, async (req, res, next) => {
  try {
    const studio = getStudioChallenge(req.params.problemId);
    if (studio?.owner !== 'review' || studio.entry.suite.runtime === 'python') {
      res.status(404).json({ error: { message: 'Client-side review scenario not found.' } });
      return;
    }
    const catalogUserId = getCatalogUser(req, res);
    await db.recordAiReviewRun(catalogUserId, studio.entry.id);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const feedbackSchema = z.object({
  usageId: z.string().max(120).optional(),
  feature: z.string().min(1).max(40),
  problemId: z.string().max(120).optional(),
  rating: z.enum(['up', 'down', 'flag']),
  reason: z.string().max(1000).optional(),
});

// GET /api/ai/status
router.get('/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const repo = getAiRepository();
    const catalogUserId = getCatalogUser(req, res);
    const facts = await loadServerFacts({
      user: req.user,
      catalogUserId,
      mode: 'concept',
    });
    const creditLimit = getCreditLimitForFacts(facts);
    const periodStart = currentBillingPeriodStart();
    const quota = await repo.getQuota(facts.userId, periodStart, creditLimit);
    const flags = await repo.getRuntimeFlags();

    res.json({
      constitutionVersion: CONSTITUTION_VERSION,
      globalEnabled: flags.globalEnabled,
      liveAvailable: flags.globalEnabled && defaultModelRouter.hasAnyConfiguredProvider()
        && (await repo.getTodaySpendMicroUsd()) < flags.dailySpendCapMicroUsd,
      disabledModes: flags.disabledModes,
      plan: facts.userPlan,
      isAuthenticated: facts.isAuthenticated,
      credits: {
        limit: quota.creditsLimit,
        used: quota.creditsUsed,
        remaining: Math.max(0, quota.creditsLimit - quota.creditsUsed),
        periodStart: quota.periodStart,
      },
      creditCosts: MODE_CREDIT_COSTS,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/hints/:problemId ($0 pre-generated ladder gated by ServerFacts)
router.get('/hints/:problemId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const studio = getStudioChallenge(req.params.problemId);
    const problemId = studio?.entry.id ?? req.params.problemId;
    const contestId = typeof req.query.contestId === 'string' ? req.query.contestId : undefined;
    const roundId = typeof req.query.roundId === 'string' ? req.query.roundId : undefined;
    const assessmentId = typeof req.query.assessmentId === 'string' ? req.query.assessmentId : undefined;
    const confirmAssisted = req.query.assisted === 'true';

    const catalogUserId = getCatalogUser(req, res);
    const facts = await loadServerFacts({
      user: req.user,
      catalogUserId,
      mode: studio?.owner === 'mastery' ? 'mastery' : studio?.owner === 'review' ? 'find_bug'
        : studio?.owner === 'role_specific' ? 'role_specific' : 'learn',
      problemId,
      contestId,
      roundId,
      assessmentId,
      confirmAssistedReveal: confirmAssisted,
    });

    if (facts.integrityLock) {
      res.status(403).json({
        error: {
          code: 'INTEGRITY_LOCK',
          message: facts.integrityReason || 'Hints are disabled during proctored sessions.',
        },
        ruleIds: ['N2'],
      });
      return;
    }

    const repo = getAiRepository();
    const all = await repo.listPregeneratedHints(problemId, facts.locale);
    const options = {
      canaries: [makeCanaryToken(problemId)],
      masteryAvoidKeywords: studio?.owner === 'mastery' ? masteryPatternTerms(studio.entry) : undefined,
      reviewPlantedBugs: studio?.owner === 'review' ? studio.entry.plantedBugs : undefined,
    };
    const unlocked = all.filter((h) => h.reviewedBy && h.level <= facts.allowedHintLevel
      && runOutputGate(h.body, { ...facts, effectiveHintLevel: h.level }, options).ok)
      .map(({ level, body }) => ({ level, body }));

    res.json({
      problemId,
      allowedHintLevel: facts.allowedHintLevel,
      isAssisted: facts.isAssisted,
      masteryDiagnosed: facts.masteryDiagnosed,
      minutesOnProblem: facts.minutesOnProblem,
      submissionCount: facts.submissionCount,
      failedSubmissionCount: facts.failedSubmissionCount,
      hints: unlocked,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/feedback
router.post('/feedback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = feedbackSchema.parse(req.body);
    const catalogUserId = getCatalogUser(req, res);
    const userId = req.user?.id || catalogUserId;
    const saved = await getAiRepository().createFeedback({
      userId,
      usageId: body.usageId,
      feature: body.feature,
      problemId: body.problemId,
      rating: body.rating,
      reason: body.reason,
    });
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/:mode (11-step constitutional pipeline; streams SSE when Accept: text/event-stream)
router.post(
  '/:mode',
  aiMinuteLimiter,
  aiConcurrencyLimiter(2),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const modeParam = req.params.mode as AiMode;
      if (!VALID_MODES.has(modeParam)) {
        res.status(404).json({
          error: { code: 'UNKNOWN_AI_MODE', message: `Unsupported AI mode '${req.params.mode}'.` },
        });
        return;
      }

      const body = aiRequestSchema.parse(req.body);
      const catalogUserId = getCatalogUser(req, res);
      const wantsStream =
        req.query.stream === 'true' ||
        (req.headers.accept || '').includes('text/event-stream');

      const abortController = new AbortController();
      res.once('close', () => {
        if (!res.writableEnded) abortController.abort();
      });

      function startStream() {
        if (res.headersSent) return;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }

      const result = await executeAiRequest({
        user: req.user,
        catalogUserId,
        mode: modeParam,
        prompt: body.prompt,
        problemId: body.problemId,
        contestId: body.contestId,
        roundId: body.roundId,
        assessmentId: body.assessmentId,
        gradeReceipt: body.gradeReceipt,
        requestedHintLevel: body.requestedHintLevel as HintLevel | undefined,
        confirmAssistedReveal: body.confirmAssistedReveal,
        studioTask: body.studioTask,
        drillLine: body.drillLine,
        files: body.files,
        code: body.code,
        language: body.language,
        logs: body.logs,
        failureSignature: body.failureSignature,
        repoSlices: body.repoSlices,
        history: body.history,
        signal: abortController.signal,
        onDelta: wantsStream
          ? (chunk) => {
              if (!res.destroyed && !res.writableEnded) {
                startStream();
                res.write(`event: delta\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
              }
            }
          : undefined,
      });

      if (res.destroyed) return;
      if (wantsStream && result.status < 400) {
        if (!res.writableEnded) {
          startStream();
          res.write(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
          res.end();
        }
        return;
      }

      res.status(result.status).json(result.status === 403
        ? { ...result, error: { code: 'INTEGRITY_LOCK', message: result.text } }
        : result);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        if (!res.writableEnded) res.end();
        return;
      }
      next(err);
    }
  },
);

export default router;
