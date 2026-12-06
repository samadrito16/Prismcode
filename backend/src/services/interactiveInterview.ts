import type { PublicUser } from '../types/index.js';
import { findCatalogProblem, getPool } from '../data/questionCatalog.js';
import { systemDesignPrompts } from '../data/interview/systemDesignPrompts.js';
import { db } from '../db/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildSanitizedProblemBrief, executeAiRequest } from './ai/pipeline.js';
import { fallbackInterviewQuestion, isInterviewTurn, parseInterviewRubric } from './ai/interviewGate.js';
import { classifyInputDeterministic, maskSecretsAndPii, runOutputGate } from './ai/gates.js';
import { loadServerFacts } from './ai/serverFacts.js';
import { canvasSchema, codingWorkSchema, rubricSchema } from '../shared/interview/schemas.js';
import { getPlatformStateRepository, type InteractiveInterviewSession } from './platformStateRepository.js';
import {
  interviewPhases, rubricDimensions,
  type CodingWork, type SessionDetail, type StaffRubric, type SystemDesignCanvasState,
} from '../shared/interview/types.js';

export const maxInterviewTurns = 8;

export function assertInteractiveAllowed(userId: string) {
  if (db.hasActiveAiProctorSession(userId, Date.now())) {
    throw new AppError('Interactive interviews are unavailable during a proctored session.', 403, 'INTEGRITY_LOCK');
  }
}

export function interviewPhase(session: InteractiveInterviewSession) {
  const turns = session.transcript.filter(message => message.role === 'learner').length;
  return interviewPhases[Math.min(interviewPhases.length - 1, Math.floor(turns / 2))];
}

export function codingChoices() {
  return getPool('practice').filter(problem => Boolean(problem.starterCode?.javascript));
}

export function sessionDetail(session: InteractiveInterviewSession): SessionDetail {
  const problem = session.problemId ? findCatalogProblem(session.problemId) : undefined;
  const design = session.kind === 'system_design' ? systemDesignPrompts.find(prompt => prompt.id === session.presetId) : undefined;
  const coding = session.kind === 'coding_interactive' && problem?.owner === 'practice' ? {
    id: problem.id, title: problem.title, description: problem.description, difficulty: problem.difficulty,
    constraints: problem.constraints, examples: problem.examples.map(({ input, output }) => ({ input, output })),
    starterCode: { javascript: problem.starterCode?.javascript, typescript: problem.starterCode?.typescript, python: problem.starterCode?.python },
  } : undefined;
  return { session: {
    id: session.id, kind: session.kind, presetId: session.presetId, status: session.status, problemId: session.problemId,
    startedAt: session.startedAt, completedAt: session.completedAt, transcript: session.transcript.map(({ work, ...message }) => message),
    canvasState: canvasSchema.safeParse(session.canvasState).data ?? null,
    codingWork: codingWorkSchema.safeParse(session.codingWork).data ?? null,
    rubricReport: rubricSchema.safeParse(session.rubricReport).data ?? null,
  }, design, coding, phase: interviewPhase(session), maxTurns: maxInterviewTurns };
}

export function interviewBrief(session: InteractiveInterviewSession) {
  const design = sessionDetail(session).design;
  if (design) return [design.title, design.brief, 'Scale targets: ' + design.targets.join('. '),
    'Evaluation checkpoints: ' + design.checkpoints.join('. '),
    'Capacity assumptions: ' + JSON.stringify(design.capacity)].join('\n');
  return buildSanitizedProblemBrief(session.problemId ?? undefined);
}

type Snapshot = { canvasState?: SystemDesignCanvasState | null; codingWork?: CodingWork };
function snapshotFor(session: InteractiveInterviewSession, snapshot: Snapshot) {
  if (session.kind === 'system_design') {
    if (snapshot.codingWork) throw new AppError('This interview uses a design canvas.', 400, 'INVALID_WORK');
    return { canvasState: snapshot.canvasState === undefined ? session.canvasState : snapshot.canvasState };
  }
  if (snapshot.canvasState !== undefined) throw new AppError('This interview uses the code editor.', 400, 'INVALID_WORK');
  return { codingWork: snapshot.codingWork ?? session.codingWork };
}

export async function getOwnedInterview(userId: string, id: string) {
  const session = await getPlatformStateRepository().getInterviewSession(userId, id);
  if (!session) throw new AppError('Interview session not found.', 404, 'NOT_FOUND');
  return session;
}

const inProgress = new Set<string>();
export async function withInterviewMutation<T>(id: string, work: () => Promise<T>) {
  if (inProgress.has(id)) throw new AppError('Another interview request is in progress.', 409, 'INTERVIEW_BUSY');
  inProgress.add(id);
  try { return await work(); } finally { inProgress.delete(id); }
}

function assertTurnAvailable(session: InteractiveInterviewSession) {
  if (session.status !== 'active') throw new AppError('This interview is complete.', 409, 'INTERVIEW_INACTIVE');
  if (session.transcript.filter(message => message.role === 'learner').length >= maxInterviewTurns) {
    throw new AppError('Complete this interview to see your scorecard.', 409, 'TURN_LIMIT');
  }
}

export async function appendInterviewExchange(session: InteractiveInterviewSession, learner: string, interviewer: string, snapshot: Snapshot = {}) {
  assertInteractiveAllowed(session.userId);
  assertTurnAvailable(session);
  const phase = interviewPhase(session);
  const timestamp = new Date().toISOString();
  const work = snapshotFor(session, snapshot);
  const updated = await getPlatformStateRepository().updateInterviewSession(session.userId, session.id, {
    previousTranscript: session.transcript, ...snapshot,
    transcript: [...session.transcript, { role: 'learner', text: learner, timestamp, phase, work },
      { role: 'interviewer', text: interviewer, timestamp, phase }],
  });
  if (!updated) throw new AppError('The interview changed. Reload it before continuing.', 409, 'INTERVIEW_CHANGED');
  return updated;
}

export async function runInterviewTurn(user: PublicUser, id: string, text: string, snapshot: Snapshot,
  signal?: AbortSignal, generate = executeAiRequest) {
  return withInterviewMutation(id, async () => {
    const session = await getOwnedInterview(user.id, id);
    assertInteractiveAllowed(user.id);
    assertTurnAvailable(session);
    const work = snapshotFor(session, snapshot);
    const phase = interviewPhase(session);
    const learner = maskSecretsAndPii(text).maskedText;
    const result = await generate({
      user, catalogUserId: user.id, mode: 'interview_turn', interviewSessionId: id, interviewPhase: phase,
      interviewBrief: interviewBrief(session), prompt: learner, code: codingWorkSchema.safeParse(work.codingWork).data?.code,
      repoSlices: work.canvasState ? JSON.stringify(work.canvasState) : undefined, signal,
      history: session.transcript.map(message => ({ role: message.role === 'learner' ? 'user' : 'assistant', content: message.text })),
    });
    if (!result.ok || result.cacheStatus === 'canned_refusal') throw new AppError(result.text || 'The interviewer is unavailable.', result.status >= 400 ? result.status : 422, 'INTERVIEW_TURN');
    const reply = isInterviewTurn(result.text) ? result.text : fallbackInterviewQuestion(phase);
    return sessionDetail(await appendInterviewExchange(session, learner, reply, snapshot));
  });
}

export async function finishInterview(user: PublicUser, id: string, snapshot: Snapshot, signal?: AbortSignal, generate = executeAiRequest) {
  return withInterviewMutation(id, async () => {
    const session = await getOwnedInterview(user.id, id);
    assertInteractiveAllowed(user.id);
    if (session.status === 'completed') {
      const report = rubricSchema.safeParse(session.rubricReport).data;
      if (report) await writeInterviewStudyGaps(session, report);
      return sessionDetail(session);
    }
    if (!session.transcript.some(message => message.role === 'learner')) {
      throw new AppError('Send at least one interview response before requesting your scorecard.', 422, 'INTERVIEW_EMPTY');
    }
    const work = snapshotFor(session, snapshot);
    const result = await generate({
      user, catalogUserId: user.id, mode: session.kind === 'system_design' ? 'system_design_review' : 'interview_turn',
      interviewSessionId: id, interviewPhase: interviewPhase(session), interviewGrade: true, interviewBrief: interviewBrief(session),
      prompt: 'Assess the complete interactive interview and final submitted work.',
      code: codingWorkSchema.safeParse(work.codingWork).data?.code,
      repoSlices: JSON.stringify({ transcript: session.transcript.map(({ work: turnWork, ...message }) => message), canvas: work.canvasState }), signal,
    });
    if (!result.ok) throw new AppError(result.text || 'The scorecard is unavailable.', result.status >= 400 ? result.status : 422, 'INTERVIEW_GRADE');
    const rubric = parseInterviewRubric(result.text);
    if (!rubric) throw new AppError('The interviewer could not produce a valid scorecard. Try again.', 502, 'INVALID_RUBRIC');
    assertInteractiveAllowed(user.id);
    const updated = await getPlatformStateRepository().updateInterviewSession(user.id, id, {
      previousTranscript: session.transcript, ...work, complete: true, rubricReport: rubric,
    });
    if (!updated) throw new AppError('The interview changed. Reload before completing it.', 409, 'INTERVIEW_CHANGED');
    await writeInterviewStudyGaps(updated, rubric);
    return sessionDetail(updated);
  });
}

export async function writeInterviewStudyGaps(session: InteractiveInterviewSession, rubric: StaffRubric) {
  const queueItems = rubricDimensions.filter(({ id }) => rubric[id].score <= 3).map(({ id, label }) => ({
    id: session.id + ':' + id, kind: 'interactive_interview_review', sourceSessionId: session.id,
    problemId: session.problemId, presetId: session.presetId, dimension: id, title: label,
    score: rubric[id].score, suggestion: rubric[id].improvement, dueAt: session.completedAt,
  }));
  if (queueItems.length) await getPlatformStateRepository().mergeAdaptiveQueueItems(session.userId, queueItems);
}

export async function authorizeInterviewVoice(user: PublicUser, id: string) {
  assertInteractiveAllowed(user.id);
  const session = await getOwnedInterview(user.id, id);
  assertTurnAvailable(session);
  const facts = await loadServerFacts({ user, catalogUserId: user.id, mode: 'interview_turn', interviewSessionId: id });
  if (facts.integrityLock) throw new AppError('This interview is unavailable.', 403, 'INTEGRITY_LOCK');
  return { facts, session };
}

export async function commitVoiceInterviewTurn(user: PublicUser, id: string, previous: InteractiveInterviewSession, text: string, draftReply: string) {
  return withInterviewMutation(id, async () => {
    const { facts, session } = await authorizeInterviewVoice(user, id);
    if (JSON.stringify(session.transcript) !== JSON.stringify(previous.transcript)) {
      throw new AppError('The interview changed. Reconnect voice to continue.', 409, 'INTERVIEW_CHANGED');
    }
    if (text.trim().length > 1800) throw new AppError('Use a shorter response and try again.', 422, 'INTERVIEW_TURN');
    const learner = maskSecretsAndPii(text).maskedText.trim().slice(0, 1800);
    if (!learner) return;
    const verdict = classifyInputDeterministic(learner, '', facts);
    if (verdict.action !== 'allow') throw new AppError(verdict.cannedReply || 'Please try another response.', 422, 'INTERVIEW_TURN');
    const output = runOutputGate(draftReply, facts);
    const gated = output.ok && output.sanitizedText === draftReply.trim();
    const reply = gated ? output.sanitizedText : fallbackInterviewQuestion(interviewPhase(session));
    return { session: await appendInterviewExchange(session, learner, reply), learner, reply, gated };
  });
}
