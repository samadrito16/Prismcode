import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getPlatformStateRepository } from '../services/platformStateRepository.js';

function privateStateRouter() {
  const router = Router();
  router.use(requireAuth);
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });
  return router;
}

const slug = z.string().max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const sessionId = z.string().uuid();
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

const filePath = z.string().max(240).regex(/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/)
  .refine(value => value.split('/').every(segment => !['.', '..', '__proto__', 'constructor', 'prototype'].includes(segment)),
    'Use a relative project file path.');
const draft = z.object({
  filesSnapshot: z.record(filePath, z.string().max(65_536))
    .refine(files => Object.keys(files).length <= 100, 'A project snapshot can contain at most 100 files.'),
}).strict();
const interviewStart = z.object({
  kind: z.enum(['coding_interactive', 'system_design']),
  presetId: slug,
  problemId: slug.optional(),
}).strict();
const canvas = z.object({ canvasState: z.record(z.unknown()).nullable() }).strict();

function assertInteractiveAllowed(userId: string) {
  if (db.hasActiveAiProctorSession(userId, Date.now())) {
    throw new AppError('Interactive interviews are unavailable during a proctored session.', 403, 'INTEGRITY_LOCK');
  }
}

export const adaptiveRouter = privateStateRouter();
adaptiveRouter.get('/state', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().getAdaptiveState(req.user!.id)); }
  catch (error) { next(error); }
});
adaptiveRouter.put('/state', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().saveAdaptiveState(req.user!.id, adaptiveSync.parse(req.body))); }
  catch (error) { next(error); }
});

export const projectRouter = privateStateRouter();
projectRouter.get('/', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().listProjectProgress(req.user!.id)); }
  catch (error) { next(error); }
});
projectRouter.get('/:projectId', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().getProjectProgress(req.user!.id, slug.parse(req.params.projectId))); }
  catch (error) { next(error); }
});
projectRouter.put('/:projectId', async (req, res, next) => {
  try {
    const patch = draft.parse(req.body);
    // Validate raw keys too: Zod drops prototype keys when constructing records.
    for (const key of Object.keys(req.body.filesSnapshot)) filePath.parse(key);
    res.json(await getPlatformStateRepository().saveProjectProgress(req.user!.id, slug.parse(req.params.projectId), patch));
  } catch (error) { next(error); }
});

export const interactiveInterviewRouter = privateStateRouter();
interactiveInterviewRouter.get('/', async (req, res, next) => {
  try { res.json(await getPlatformStateRepository().listInterviewSessions(req.user!.id)); }
  catch (error) { next(error); }
});
interactiveInterviewRouter.post('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    assertInteractiveAllowed(userId);
    const input = interviewStart.parse(req.body);
    res.status(201).json(await getPlatformStateRepository().createInterviewSession(userId, input));
  } catch (error) { next(error); }
});
interactiveInterviewRouter.get('/:id', async (req, res, next) => {
  try {
    const session = await getPlatformStateRepository().getInterviewSession(req.user!.id, sessionId.parse(req.params.id));
    if (!session) throw new AppError('Interview session not found.', 404, 'NOT_FOUND');
    res.json(session);
  } catch (error) { next(error); }
});
interactiveInterviewRouter.put('/:id/canvas', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    assertInteractiveAllowed(userId);
    const id = sessionId.parse(req.params.id);
    const { canvasState } = canvas.parse(req.body);
    const repo = getPlatformStateRepository();
    const session = await repo.getInterviewSession(userId, id);
    if (!session) throw new AppError('Interview session not found.', 404, 'NOT_FOUND');
    if (session.kind !== 'system_design') throw new AppError('This interview has no design canvas.', 409, 'INVALID_INTERVIEW_KIND');
    // Express's JSON parser guarantees the canvas is serializable. The design studio owns its layout schema.
    const updated = await repo.updateInterviewSession(userId, id, { canvasState: canvasState as Prisma.JsonObject | null });
    if (!updated) throw new AppError('The design interview is no longer active.', 409, 'INTERVIEW_INACTIVE');
    res.json(updated);
  } catch (error) { next(error); }
});
