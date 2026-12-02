import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { PublicUser } from '../../types/index.js';
import { getCreditLimitForFacts } from './pipeline.js';
import { currentBillingPeriodStart, getAiRepository } from './repository.js';
import { loadServerFacts } from './serverFacts.js';
import { SCREEN_RATE, VOICE_RATE } from './liveSession.js';
import type { AiRuntimeFlags } from './types.js';

const id = z.string().min(1).max(120);
export const liveProblemId = id.optional();
const debriefScope = z.union([
  z.object({ roundId: id }).strict(),
  z.object({ assessmentId: id, completionReceipt: z.string().min(1).max(2048) }).strict(),
  z.object({ contestId: id }).strict(),
]);
export const liveRequestSchema = z.object({
  voice: z.string().max(40).optional(),
  problemId: liveProblemId,
  sharePage: z.boolean().optional(),
  debriefScope: debriefScope.optional(),
});

export type LiveRequest = z.infer<typeof liveRequestSchema>;
type LiveVoice = typeof config.ai.live.allowedVoices[number];
interface LiveTicket {
  user: PublicUser;
  request: LiveRequest;
  expiresAt: number;
  localSessionId?: string;
}
const tickets = new Map<string, LiveTicket>();
const TICKET_SECONDS = 30;

export function selectLiveVoice(voice?: string): LiveVoice {
  return config.ai.live.allowedVoices.find(allowed => allowed === voice) ?? config.ai.live.defaultVoice;
}

export function liveAvailability(flags: AiRuntimeFlags, spend: number) {
  return {
    enabled: Boolean(config.ai.enabled && config.ai.live.enabled && config.ai.geminiApiKey
      && flags.globalEnabled && !flags.disabledModes.live_coach && spend < flags.dailySpendCapMicroUsd),
    voiceCreditPerMinute: VOICE_RATE,
    screenCreditPerMinute: SCREEN_RATE,
    allowedVoices: config.ai.live.allowedVoices,
    maxSessionSeconds: config.ai.live.maxSessionSeconds,
  };
}

export async function authorizeLiveSession(user: PublicUser | undefined, request: LiveRequest) {
  if (!user) throw new AppError('Sign in to use Live Coach.', 401, 'SESSION_EXPIRED');
  const repository = getAiRepository();
  const facts = await loadServerFacts({
    user, catalogUserId: user.id, mode: request.debriefScope ? 'debrief' : 'live_coach',
    problemId: request.problemId, ...request.debriefScope,
  });
  if (facts.integrityLock) throw new AppError(facts.integrityReason || 'Live Coach is locked.', 403, 'INTEGRITY_LOCK');
  const [flags, spend] = await Promise.all([repository.getRuntimeFlags(), repository.getTodaySpendMicroUsd()]);
  if (!liveAvailability(flags, spend).enabled || (request.debriefScope && flags.disabledModes.debrief)) {
    throw new AppError('Live Coach is temporarily unavailable.', 503, 'LIVE_UNAVAILABLE');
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
  const now = Date.now();
  for (const [key, ticket] of tickets) {
    if (ticket.expiresAt <= now || ticket.user.id === user.id) tickets.delete(key);
  }
  const token = randomBytes(32).toString('base64url');
  tickets.set(token, { user, request, localSessionId, expiresAt: now + TICKET_SECONDS * 1000 });
  return { token, expiresInSeconds: TICKET_SECONDS };
}

export function consumeLiveTicket(token: string): LiveTicket | undefined {
  const ticket = tickets.get(token);
  tickets.delete(token);
  if (ticket && ticket.expiresAt > Date.now()) return ticket;
}
