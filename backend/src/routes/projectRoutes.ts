import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { aiMinuteLimiter, executionLimiter, dailyExecutionQuotaLimiter } from '../middleware/rateLimiter.js';
import { AppError } from '../middleware/errorHandler.js';
import { db } from '../db/database.js';
import raw from '../data/projectsCatalog.json' with { type: 'json' };
import { getPlatformStateRepository } from '../services/platformStateRepository.js';
import { verifyProjectMilestone } from '../services/execution/projectVerification.js';
import { reviewMilestone } from '../services/execution/projectReview.js';
import { starterThrough, withStarters, testEntry, type GuidedProject } from '../shared/projects/types.js';

const projects = raw as unknown as GuidedProject[];
const path = z.string().max(160).regex(/^[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*)*\.(?:ts|js|json|sql)$/)
  .refine(value => value !== testEntry && value.split('/').every(part => !['constructor','prototype','__proto__'].includes(part)));
const draft = z.object({ filesSnapshot: z.record(path, z.string().max(32768)) }).strict()
  .refine(({filesSnapshot}) => Object.keys(filesSnapshot).length <= 40 && Object.values(filesSnapshot).join('').length <= 70_000, 'Project exceeds workspace limits.');
const review = z.object({ milestoneId: z.string().max(80), filesSnapshot: draft.innerType().shape.filesSnapshot }).strict();
function assertUnlockedFiles(project: GuidedProject, order: number, files: Record<string,string>) {
  const locked = project.milestones.slice(order + 1).flatMap(step => Object.keys(step.starterPatch));
  if (locked.some(name => Object.hasOwn(files,name))) throw new AppError('A file belongs to a locked milestone.',409,'MILESTONE_LOCKED');
}
const active = new Set<string>();
const repo = getPlatformStateRepository;
export function createProjectRouter(verify = verifyProjectMilestone, reviewWork = reviewMilestone) {
const router = Router();
const assertNoProctor = (userId: string) => {
  if (db.hasActiveAiProctorSession(userId, Date.now())) throw new AppError('Projects are unavailable during a proctored session.', 403, 'INTEGRITY_LOCK');
};

router.use(requireAuth);
router.use((_req,res,next) => { res.setHeader('Cache-Control','private, no-store'); next(); });
router.get('/', async (req,res,next) => {
  try { res.json(await repo().listProjectProgress(req.user!.id)); } catch (e) { next(e); }
});
router.get('/:projectId', async (req,res,next) => {
  try { res.json(await repo().getProjectProgress(req.user!.id, req.params.projectId)); } catch (e) { next(e); }
});
router.put('/:projectId', async (req,res,next) => {
  try {
    const user = req.user!.id;
    assertNoProctor(user);
    if (active.has(JSON.stringify([user, req.params.projectId]))) throw new AppError('Wait for the review to finish.',409);
    const parsed = draft.parse(req.body);
    for (const key of Object.keys(req.body.filesSnapshot)) path.parse(key);
    const project = projects.find(item => item.id === req.params.projectId);
    if (project) {
      const existing = await repo().getProjectProgress(user,project.id);
      assertUnlockedFiles(project,existing?.unlockedMilestone ?? 0,parsed.filesSnapshot);
    }
    res.json(await repo().saveProjectProgress(user,req.params.projectId,parsed));
  } catch (e) { next(e); }
});
router.post('/:projectId/review', aiMinuteLimiter, executionLimiter, dailyExecutionQuotaLimiter, async (req,res,next) => {
  const user = req.user!;
  const key = JSON.stringify([user.id, req.params.projectId]);
  let acquired = false;
  try {
    assertNoProctor(user.id);
    const project = projects.find(item => item.id === req.params.projectId);
    if (!project) throw new AppError('Project not found.',404);
    const body = review.parse(req.body);
    const { filesSnapshot } = draft.parse({filesSnapshot:body.filesSnapshot});
    for (const key of Object.keys(req.body.filesSnapshot)) path.parse(key);
    if (active.has(key)) throw new AppError('A review is already running.',409);
    active.add(key); acquired = true;
    const previous = await repo().getProjectProgress(user.id,project.id);
    const order = previous?.unlockedMilestone ?? 0;
    const milestone = project.milestones[order];
    if (!milestone || milestone.id !== body.milestoneId) throw new AppError('Select the currently unlocked milestone.',409,'MILESTONE_LOCKED');
    assertUnlockedFiles(project,order,filesSnapshot);
    const files = withStarters(project, order, filesSnapshot);
    const ip = (req.ip || req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/,'');
    await db.incrementExecutionUsage(user.id,ip);
    const checks = [];
    // Re-run earlier contracts against the current snapshot to catch regressions.
    for (const step of project.milestones.slice(0,order+1)) {
      const rows = await verify(step,files);
      checks.push(...rows);
      if (!rows.length || rows.some(result => !result.passed)) { res.json({ checks, review: null }); return; }
    }
    const result = await reviewWork(user,milestone,starterThrough(project,order),files);
    assertNoProctor(user.id);
    const progress = await repo().commitProjectReview(user.id,project.id,order,{
      filesSnapshot:files, unlockedMilestone:order+Number(result.passed),
      completedMilestones:result.passed ? [...(previous?.completedMilestones ?? []),milestone.id] : previous?.completedMilestones ?? [],
      reviewReports:[...(previous?.reviewReports ?? []).filter(item => item.milestoneId !== milestone.id),result],
    });
    if (!progress) throw new AppError('The milestone changed during review. Reload your project.',409);
    res.json({ checks, review:result, progress });
  } catch (e) { next(e); } finally { if (acquired) active.delete(key); }
});
return router;
}
export const projectRouter = createProjectRouter();
