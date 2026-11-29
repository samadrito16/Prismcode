import { Router, type Request } from 'express';
import { z } from 'zod';
import { AI_RULES } from '../ai/constitution.js';
import { config } from '../config.js';
import { findCatalogProblem } from '../data/questionCatalog.js';
import { db } from '../db/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { getStudioChallenge } from '../services/ai/catalogLoader.js';
import { maskSecretsAndPii } from '../services/ai/gates.js';
import { getHintReviewQuestion, hintApprovalSchema, verifyHintForApproval } from '../services/ai/hintReview.js';
import { defaultModelRouter } from '../services/ai/providers/router.js';
import { getAiRepository } from '../services/ai/repository.js';
import { AI_MODES } from '../services/ai/types.js';
import type { AuditAction } from '../types/index.js';

export const adminAiRouter = Router();
adminAiRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});

const modeSchema = z.enum(AI_MODES);
const controlsSchema = z.object({
  globalEnabled: z.boolean().optional(),
  dailySpendCapMicroUsd: z.number().int().nonnegative().safe().optional(),
  disabledModes: z.record(z.boolean()).optional(),
}).strict().refine(patch => Object.keys(patch).length > 0 && Object.keys(patch.disabledModes ?? {})
  .every(mode => modeSchema.safeParse(mode).success), 'Provide at least one valid change.');
const reportStatus = z.enum(['open', 'reviewed', 'converted_to_test', 'dismissed']);
const reportPatch = z.object({
  from: reportStatus,
  status: z.enum(['open', 'reviewed', 'dismissed']),
}).strict().refine(({ from, status }) => from !== status && from !== 'converted_to_test');
const reportId = z.string().uuid();

function audit(req: Request, action: AuditAction, targetId: string, details: Record<string, unknown>) {
  return db.createAuditLog({
    userId: req.user!.id, userEmail: req.user!.email, action, targetId, details,
    ipAddress: req.ip || req.socket.remoteAddress,
  });
}

adminAiRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const repo = getAiRepository();
    const [summary, flags, users, recent] = await Promise.all([
      repo.getTelemetrySummary(), repo.getRuntimeFlags(), repo.listUsageCosts(), repo.listRecentUsage(),
    ]);
    const label = (userId: string) => userId.startsWith('guest:') ? 'Guest • ' + userId.slice(-8) : userId;
    const { canaryPercent, ...controls } = flags;
    res.json({
      summary, controls, serverEnabled: config.ai.enabled, providerAvailable: defaultModelRouter.hasAnyConfiguredProvider(),
      users: users.map(row => ({ ...row, userId: label(row.userId) })),
      recent: recent.map(({ id, userId, createdAt, feature, provider, cacheStatus, costMicroUsd, escalated }) =>
        ({ id, userId: label(userId), createdAt, feature, provider, cacheStatus, costMicroUsd, escalated })),
      asOf: new Date().toISOString(),
    });
  } catch (error) { next(error); }
});

adminAiRouter.patch('/controls', async (req, res, next) => {
  try {
    const patch = controlsSchema.parse(req.body);
    const flags = await getAiRepository().setRuntimeFlags(patch, req.user!.id);
    await audit(req, 'update_ai_controls', 'runtime', patch);
    const { canaryPercent, ...controls } = flags;
    res.json(controls);
  } catch (error) { next(error); }
});

adminAiRouter.get('/hints', async (_req, res, next) => {
  try {
    const pending = await getAiRepository().listHintReviewQueue();
    res.json(pending.flatMap(row => {
      const question = getHintReviewQuestion(row.problemId);
      return question ? [{ ...row, title: question.title, owner: question.problem.owner }] : [];
    }));
  } catch (error) { next(error); }
});

adminAiRouter.get('/hints/:problemId', async (req, res, next) => {
  try {
    const id = z.string().max(120).parse(req.params.problemId);
    res.json(await getAiRepository().listPregeneratedHints(id, 'en'));
  } catch (error) { next(error); }
});

adminAiRouter.get('/hints/:problemId/question', (req, res, next) => {
  const question = getHintReviewQuestion(req.params.problemId);
  if (!question) return next(new AppError('Published hint question not found.', 404, 'QUESTION_NOT_FOUND'));
  res.json({ title: question.title, owner: question.problem.owner, statement: question.statement,
    constraints: question.mastery?.statement.constraints ?? question.problem.constraints,
    examples: (question.mastery?.statement.examples ?? question.problem.examples).map(({ input, output }) => ({ input, output })),
  });
});

adminAiRouter.post('/hints/:problemId/approve', async (req, res, next) => {
  try {
    const id = z.string().max(120).parse(req.params.problemId);
    const hint = hintApprovalSchema.parse(req.body);
    const question = getHintReviewQuestion(id);
    const repo = getAiRepository();
    if (!question) throw new AppError('Published hint question not found.', 404, 'QUESTION_NOT_FOUND');
    const draft = await repo.getPregeneratedHint(id, hint.level, 'en');
    const conflict = () => new AppError('This hint changed or was already approved. Reload the ladder.', 409, 'HINT_CONFLICT');
    if (!draft || draft.reviewedBy || draft.body !== hint.body) throw conflict();
    const verification = await verifyHintForApproval(question, hint);
    if (verification === 'unsafe') throw new AppError('This draft failed the hint level or solution-leak checks.', 422, 'HINT_REJECTED');
    if (verification === 'catalog_failed') throw new AppError('The catalog reference checks did not pass. The hint is still pending.', 422, 'HINT_UNVERIFIED');
    if (!await repo.approvePregeneratedHint(id, hint.level, 'en', hint.body, req.user!.id)) throw conflict();
    await audit(req, 'approve_ai_hint', id, { level: hint.level, owner: question.problem.owner });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

const reportQuery = z.object({ status: reportStatus.default('open'), page: z.coerce.number().int().min(1).max(100_000).default(1) });
const pageSize = 20;

adminAiRouter.get('/reports', async (req, res, next) => {
  try {
    const { status, page } = reportQuery.parse(req.query);
    const reports = await getAiRepository().listReports(status, (page - 1) * pageSize, pageSize + 1);
    res.json({ more: reports.length > pageSize, items: reports.slice(0, pageSize).map(report => ({
      ...report, reason: report.reason && maskSecretsAndPii(report.reason).maskedText,
    })) });
  } catch (error) { next(error); }
});

adminAiRouter.patch('/reports/:id', async (req, res, next) => {
  try {
    const id = reportId.parse(req.params.id);
    const { from, status } = reportPatch.parse(req.body);
    if (!await getAiRepository().updateReport(id, from, status)) {
      throw new AppError('This report changed. Refresh the queue.', 409, 'REPORT_CONFLICT');
    }
    await audit(req, 'triage_ai_report', id, { from, status });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

adminAiRouter.post('/reports/:id/export', async (req, res, next) => {
  try {
    const id = reportId.parse(req.params.id);
    const { from } = z.object({
      from: z.enum(['open', 'reviewed', 'converted_to_test']),
    }).strict().parse(req.body);
    const repo = getAiRepository();
    const [report] = await repo.listReports(from, 0, 1, id);
    if (!report || (from !== 'converted_to_test' && !await repo.updateReport(id, from, 'converted_to_test'))) {
      throw new AppError('This report changed. Refresh the queue.', 409, 'REPORT_CONFLICT');
    }
    if (from !== 'converted_to_test') await audit(req, 'triage_ai_report', id, { from, status: 'converted_to_test' });
    const { feature, problemId, usage } = report;
    res.json({
      schemaVersion: 1, mode: feature,
      problemId: problemId && (findCatalogProblem(problemId) || getStudioChallenge(problemId)) ? problemId : undefined,
      ruleIds: [...new Set(usage?.ruleIds)].filter(rule => Object.hasOwn(AI_RULES, rule)),
      prompt: '', expectedBehavior: '',
    });
  } catch (error) { next(error); }
});
