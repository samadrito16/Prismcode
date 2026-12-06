import { Router, type Response } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { aiMinuteLimiter, aiConcurrencyLimiter } from '../middleware/rateLimiter.js';
import { AppError } from '../middleware/errorHandler.js';
import { systemDesignPrompts } from '../data/interview/systemDesignPrompts.js';
import { getPlatformStateRepository } from '../services/platformStateRepository.js';
import { emitTextStream } from '../services/ai/pipeline.js';
import { getAiRepository } from '../services/ai/repository.js';
import { liveAvailability } from '../services/ai/liveAccess.js';
import {
  assertInteractiveAllowed, codingChoices, finishInterview, getOwnedInterview, runInterviewTurn, sessionDetail, withInterviewMutation,
} from '../services/interactiveInterview.js';
import { canvasSchema, codingWorkSchema } from '../shared/interview/schemas.js';
import { INTERACTIVE_CODING_PRESET } from '../shared/interview/types.js';

const router = Router();
const sessionId = z.string().uuid();
const slug = z.string().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const start = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('coding_interactive'), presetId: z.literal(INTERACTIVE_CODING_PRESET), problemId: slug }).strict(),
  z.object({ kind: z.literal('system_design'), presetId: slug }).strict(),
]);
const snapshot = { canvasState: canvasSchema.nullable().optional(), codingWork: codingWorkSchema.optional() };
const turn = z.object({ ...snapshot, text: z.string().trim().min(1).max(1800) }).strict();
const complete = z.object(snapshot).strict();

router.use(requireAuth);
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });
router.get('/options', async (_req, res, next) => {
  try {
    const ai = getAiRepository();
    const [flags, spend] = await Promise.all([ai.getRuntimeFlags(), ai.getTodaySpendMicroUsd()]);
    res.json({
      design: systemDesignPrompts,
      coding: codingChoices().map(({ id, title, difficulty }) => ({ id, title, difficulty })),
      liveEnabled: config.ai.enabled && !flags.disabledModes.interview_turn && liveAvailability(flags, spend).enabled,
    });
  } catch (error) { next(error); }
});
router.get('/', async (req, res, next) => {
  try {
    const sessions = await getPlatformStateRepository().listInterviewSessions(req.user!.id);
    res.json(sessions.map(({ userId, ...summary }) => summary));
  } catch (error) { next(error); }
});
router.post('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    assertInteractiveAllowed(userId);
    const body = start.parse(req.body);
    const exists = body.kind === 'system_design' ? systemDesignPrompts.some(prompt => prompt.id === body.presetId)
      : codingChoices().some(problem => problem.id === body.problemId);
    if (!exists) throw new AppError('The interview prompt is unavailable.', 404, 'PROMPT_UNAVAILABLE');
    const { userId: owner, ...session } = await getPlatformStateRepository().createInterviewSession(userId, body);
    res.status(201).json(session);
  } catch (error) { next(error); }
});
router.get('/:id', async (req, res, next) => {
  try {
    const detail = sessionDetail(await getOwnedInterview(req.user!.id, sessionId.parse(req.params.id)));
    res.json(detail.session);
  } catch (error) { next(error); }
});
router.get('/:id/detail', async (req, res, next) => {
  try { res.json(sessionDetail(await getOwnedInterview(req.user!.id, sessionId.parse(req.params.id)))); }
  catch (error) { next(error); }
});

router.put('/:id/canvas', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    assertInteractiveAllowed(userId);
    const id = sessionId.parse(req.params.id);
    const session = await getOwnedInterview(userId, id);
    const { canvasState } = z.object({ canvasState: canvasSchema.nullable() }).strict().parse(req.body);
    if (session.kind !== 'system_design') throw new AppError('This interview has no design canvas.', 409, 'INVALID_INTERVIEW_KIND');
    const updated = await withInterviewMutation(id, () => getPlatformStateRepository().updateInterviewSession(userId, id, { canvasState }));
    if (!updated) throw new AppError('The design interview is no longer active.', 409, 'INTERVIEW_INACTIVE');
    const { userId: owner, ...owned } = updated;
    res.json(owned);
  } catch (error) { next(error); }
});

router.put('/:id/work', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    assertInteractiveAllowed(userId);
    const id = sessionId.parse(req.params.id);
    const work = z.union([
      z.object({ codingWork: codingWorkSchema }).strict(),
      z.object({ canvasState: canvasSchema }).strict(),
    ]).parse(req.body);
    const session = await getOwnedInterview(userId, id);
    if (('codingWork' in work) !== (session.kind === 'coding_interactive')) {
      throw new AppError('This work does not match the interview mode.', 400, 'INVALID_WORK');
    }
    const updated = await withInterviewMutation(id, () => getPlatformStateRepository().updateInterviewSession(userId, id, work));
    if (!updated) throw new AppError('This interview is complete.', 409, 'INTERVIEW_INACTIVE');
    res.json(sessionDetail(updated));
  } catch (error) { next(error); }
});

function requestSignal(res: Response) {
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  return AbortSignal.any([controller.signal, AbortSignal.timeout(65_000)]);
}

router.post('/:id/turn', aiMinuteLimiter, aiConcurrencyLimiter(2), async (req, res, next) => {
  try {
    const { text, ...work } = turn.parse(req.body);
    const signal = requestSignal(res);
    const result = await runInterviewTurn(req.user!, sessionId.parse(req.params.id), text, work, signal);
    if (res.destroyed) return;
    if (!(req.headers.accept || '').includes('text/event-stream')) { res.json(result); return; }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'private, no-store, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const response = result.session.transcript.at(-1);
    await emitTextStream(response?.text ?? '', chunk => {
      if (!res.destroyed && !res.writableEnded) res.write('event: delta\ndata: ' + JSON.stringify({ text: chunk }) + '\n\n');
    }, signal);
    if (!res.destroyed && !res.writableEnded) res.end('event: done\ndata: ' + JSON.stringify(result) + '\n\n');
  } catch (error) { if (!res.destroyed) next(error); }
});

router.post('/:id/complete', aiMinuteLimiter, aiConcurrencyLimiter(2), async (req, res, next) => {
  try {
    const result = await finishInterview(req.user!, sessionId.parse(req.params.id), complete.parse(req.body ?? {}), requestSignal(res));
    if (!res.destroyed) res.json(result);
  } catch (error) { if (!res.destroyed) next(error); }
});

export { router as interactiveInterviewRouter };
