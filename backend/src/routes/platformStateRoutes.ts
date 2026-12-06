import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getPlatformStateRepository } from '../services/platformStateRepository.js';

function privateStateRouter() {
  const router = Router();
  router.use(requireAuth);
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });
  return router;
}

const slug = z.string().max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const count = z.number().int().min(0).max(1_000_000);
const stage = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const isoDate = z.string().datetime({ offset: true });
const reviewDay = z.string().date().or(isoDate);
const spacedItem = z.object({
  problemId: slug,
  problemTitle: z.string().max(300).optional(),
  stage,
  status: z.enum(['pending', 'due', 'overdue', 'graduated']),
  reason: z.enum(['failed', 'solved_slowly', 'both']),
  triggerTimestamp: isoDate,
  triggerDifficulty: z.enum(['Easy', 'Medium', 'Hard']),
  nextReviewDate: reviewDay,
  lastReviewedDate: reviewDay.optional(),
  failedSubmissionsCount: count,
  slowestDurationSeconds: z.number().nonnegative().finite().optional(),
  consecutiveSuccessfulReviews: count,
  reviewHistory: z.array(z.object({
    id: slug, reviewedAt: isoDate, stage, outcome: z.enum(['passed', 'failed', 'slow']),
    durationSeconds: z.number().nonnegative().finite().optional(), notes: z.string().max(2000).optional(),
  }).strict()).max(100),
  isGraduated: z.boolean(),
  dismissed: z.boolean().optional(),
}).strict();
const adaptiveSync = z.object({
  spacedItems: z.array(spacedItem).max(1000).refine(items => new Set(items.map(item => item.problemId)).size === items.length,
    'Each problem can appear only once.'),
}).strict();

export const adaptiveRouter = privateStateRouter();
adaptiveRouter.get('/state', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().getAdaptiveState(req.user!.id)); }
  catch (error) { next(error); }
});
adaptiveRouter.put('/state', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().saveAdaptiveState(req.user!.id, adaptiveSync.parse(req.body))); }
  catch (error) { next(error); }
});
