import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { PublicUser } from '../../types/index.js';
import { getCreditLimitForFacts } from './pipeline.js';
import { currentBillingPeriodStart, getAiRepository } from './repository.js';
import { loadServerFacts } from './serverFacts.js';
import { SCREEN_RATE, VOICE_RATE } from './liveSession.js';
import { isGemini4Live, liveVoiceName, selectLiveVoice } from './liveVoices.js';
import type { AiRuntimeFlags } from './types.js';

const id = z.string().min(1).max(120);
export const liveProblemId = id.optional();
const debriefScope = z.union([
  z.object({ roundId: id }).strict(),
  z.object({ assessmentId: id, completionReceipt: z.string().min(1).max(2048) }).strict(),
  z.object({ contestId: id }).strict(),
]);
export const liveRequestSchema = z.object({
  voice: liveVoiceName.optional(),
  deeperReasoning: z.boolean().optional(),
  problemId: liveProblemId,
  sharePage: z.boolean().optional(),
  editor: z.literal(true).optional(),
  debriefScope: debriefScope.optional(),
  interviewSessionId: z.string().uuid().optional(),
}).strict().refine(request => !request.interviewSessionId || !request.editor && !request.problemId && !request.debriefScope,
  'An interactive interview uses only its saved session scope.');

export type LiveRequest = z.infer<typeof liveRequestSchema>;
interface LiveTicket {
  user: PublicUser;
  request: LiveRequest;
  voice: string;
  expiresAt: number;
  localSessionId?: string;
}
const tickets = new Map<string, LiveTicket>();
const TICKET_SECONDS = 30;

export function liveAvailability(flags: AiRuntimeFlags, spend: number) {
  return {
    enabled: Boolean(config.ai.enabled && config.ai.live.enabled && config.ai.geminiApiKey
      && flags.globalEnabled && !flags.disabledModes.live_coach && spend < flags.dailySpendCapMicroUsd),
    voiceCreditPerMinute: VOICE_RATE,
    screenCreditPerMinute: SCREEN_RATE,
    supportsDeeperReasoning: isGemini4Live(),
    maxSessionSeconds: config.ai.live.maxSessionSeconds,
  };
}

export async function authorizeLiveSession(user: PublicUser | undefined, request: LiveRequest) {
  if (!user) throw new AppError('Sign in to use Live Coach.', 401, 'SESSION_EXPIRED');
  const repository = getAiRepository();
  const facts = await loadServerFacts({
    user, catalogUserId: user.id, mode: request.interviewSessionId ? 'interview_turn' : request.debriefScope ? 'debrief' : 'live_coach',
    interviewSessionId: request.interviewSessionId,
    problemId: request.problemId, ...request.debriefScope,
  });
  if (facts.integrityLock) throw new AppError(facts.integrityReason || 'Live Coach is locked.', 403, 'INTEGRITY_LOCK');
  const [flags, spend] = await Promise.all([repository.getRuntimeFlags(), repository.getTodaySpendMicroUsd()]);
  if (!liveAvailability(flags, spend).enabled || (request.debriefScope && flags.disabledModes.debrief)
    || (request.interviewSessionId && flags.disabledModes.interview_turn)) {
    throw new AppError('Live Coach is temporarily unavailable.', 503, 'LIVE_UNAVAILABLE');
  }
  if (request.deeperReasoning && !isGemini4Live()) {
    throw new AppError('This server’s Live Coach model does not support deeper reasoning. Turn it off to use fast mode.', 503, 'LIVE_REASONING_UNAVAILABLE');
  }
  const creditLimit = getCreditLimitForFacts(facts);
  const quota = await repository.getQuota(user.id, currentBillingPeriodStart(), creditLimit);
  if (quota.creditsLimit - quota.creditsUsed < VOICE_RATE) {
    throw new AppError('You need at least one credit to start Live Coach.', 402, 'CREDITS_EXHAUSTED');
  }
  return { facts, creditLimit, repository };
}

export async function createLiveTicket(user: PublicUser | undefined, request: LiveRequest, localSessionId?: string) {
  if (!user) throw new AppError('Sign in to use Live Coach.', 401, 'SESSION_EXPIRED');
  await authorizeLiveSession(user, request);
  const voice = await selectLiveVoice(request.voice);
  const now = Date.now();
  for (const [key, ticket] of tickets) {
    if (ticket.expiresAt <= now || ticket.user.id === user.id) tickets.delete(key);
  }
  const token = randomBytes(32).toString('base64url');
  tickets.set(token, { user, request, voice, localSessionId, expiresAt: now + TICKET_SECONDS * 1000 });
  return { token, expiresInSeconds: TICKET_SECONDS };
}

export function consumeLiveTicket(token: string): LiveTicket | undefined {
  const ticket = tickets.get(token);
  tickets.delete(token);
  if (ticket && ticket.expiresAt > Date.now()) return ticket;
}
