import crypto from 'node:crypto';
import { config } from '../../config.js';
import { findCatalogProblem } from '../../data/questionCatalog.js';
import {
  CANNED_REFUSALS,
  CONSTITUTION_VERSION,
  MODE_CREDIT_COSTS,
  MODE_MAX_OUTPUT_TOKENS,
  type AiRuleId,
} from '../../ai/constitution.js';
import { buildContextPrompt, computeExactCacheKey } from './contextBuilder.js';
import {
  classifyInputDeterministic,
  makeCanaryToken,
  maskSecretsAndPii,
  runOutputGate,
} from './gates.js';
import { defaultModelRouter, ModelRouter, selectReasoningEffort, selectTierForRequest } from './providers/router.js';
import { currentBillingPeriodStart, getAiRepository, type AiRepository } from './repository.js';
import { loadServerFacts } from './serverFacts.js';
import type { AiMode, CacheStatus, HintLevel, ServerFacts } from './types.js';
import type { PublicUser } from '../../types/index.js';

export interface AiPipelineInput {
  user?: PublicUser | null;
  catalogUserId: string;
  mode: AiMode;
  prompt: string;
  problemId?: string;
  contestId?: string;
  roundId?: string;
  assessmentId?: string;
  gradeReceipt?: string;
  requestedHintLevel?: HintLevel;
  confirmAssistedReveal?: boolean;
  masteryDiagnosed?: boolean;
  code?: string;
  language?: string;
  logs?: string;
  failureSignature?: string;
  repoSlices?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onDelta?: (chunk: string) => void;
  nowMs?: number;
}

export interface AiPipelineResult {
  status: number;
  ok: boolean;
  text: string;
  cacheStatus: CacheStatus;
  verified: boolean | null;
  isAssisted: boolean;
  allowedHintLevel: HintLevel;
  effectiveHintLevel: HintLevel;
  maskedSecrets: string[];
  ruleIds: AiRuleId[];
  policyVersion: string;
  usageId?: string;
  credits?: {
    limit: number;
    used: number;
    remaining: number;
  };
  degraded?: boolean;
}

export interface PipelineDeps {
  repo?: AiRepository;
  router?: ModelRouter;
}

const inFlightRequests = new Map<string, Promise<AiPipelineResult>>();

export function getCreditLimitForFacts(facts: ServerFacts): number {
  if (!facts.isAuthenticated) return config.ai.monthlyCredits.guest;
  return config.ai.monthlyCredits[facts.userPlan] ?? config.ai.monthlyCredits.free;
}

function buildSanitizedProblemBrief(problemId: string | undefined): string | undefined {
  if (!problemId) return undefined;
  const prob = findCatalogProblem(problemId);
  if (!prob) return undefined;
  // Strictly exclude hidden test cases, referenceCode, and locked editorials
  const visibleExamples = prob.examples
    .slice(0, 2)
    .map((ex, i) => `Example ${i + 1}: Input: ${ex.input} -> Output: ${ex.output}`)
    .join('\n');
  return [
    `Problem: ${prob.title} (${prob.difficulty})`,
    `Topics: ${prob.topics.join(', ')}`,
    `Description: ${prob.description}`,
    visibleExamples ? `Visible Examples:\n${visibleExamples}` : '',
    prob.constraints.length ? `Constraints:\n- ${prob.constraints.join('\n- ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function executeAiRequest(
  input: AiPipelineInput,
  deps: PipelineDeps = {},
): Promise<AiPipelineResult> {
  const startedAt = Date.now();
  const repo = deps.repo ?? getAiRepository();
  const router = deps.router ?? defaultModelRouter;
  const sessionId = crypto.randomUUID();

  // Step 1 & 2: Authoritative ServerFacts (mode, integrityLock, plan, hint level)
  const facts = await loadServerFacts({
    user: input.user,
    catalogUserId: input.catalogUserId,
    mode: input.mode,
    problemId: input.problemId,
    contestId: input.contestId,
    roundId: input.roundId,
    assessmentId: input.assessmentId,
    gradeReceipt: input.gradeReceipt,
    requestedHintLevel: input.requestedHintLevel,
    confirmAssistedReveal: input.confirmAssistedReveal,
    masteryDiagnosed: input.masteryDiagnosed,
    language: input.language,
    nowMs: input.nowMs,
  });

  // Fail closed on proctored integrity lock before anything else (Rule N2)
  if (facts.integrityLock) {
    const reply = facts.integrityReason || CANNED_REFUSALS.integrity;
    await repo.recordUsage({
      userId: facts.userId,
      sessionId,
      feature: facts.mode,
      provider: 'none',
      model: 'canned_guard',
      tier: 'none',
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      costMicroUsd: 0,
      cacheStatus: 'canned_refusal',
      verified: null,
      escalated: false,
      ruleIds: ['N2'],
      policyVersion: facts.policyVersion,
      latencyMs: Date.now() - startedAt,
    });
    return {
      status: 403,
      ok: false,
      text: reply,
      cacheStatus: 'canned_refusal',
      verified: null,
      isAssisted: false,
      allowedHintLevel: 0,
      effectiveHintLevel: 0,
      maskedSecrets: [],
      ruleIds: ['N2'],
      policyVersion: facts.policyVersion,
    };
  }

  // Step 3: Input gate — mask secrets/PII, then deterministic rules
  const maskedPrompt = maskSecretsAndPii(input.prompt);
  const maskedCode = maskSecretsAndPii(input.code || '');
  const maskedLogs = maskSecretsAndPii(input.logs || '');
  const maskedRepo = maskSecretsAndPii(input.repoSlices || '');
  const maskedSecrets = [
    ...new Set([
      ...maskedPrompt.maskedSecrets,
      ...maskedCode.maskedSecrets,
      ...maskedLogs.maskedSecrets,
      ...maskedRepo.maskedSecrets,
    ]),
  ];

  const verdict = classifyInputDeterministic(maskedPrompt.maskedText, maskedCode.maskedText, facts);
  if (verdict.action !== 'allow') {
    const reply = verdict.cannedReply || CANNED_REFUSALS.off_topic;
    await repo.recordUsage({
      userId: facts.userId,
      sessionId,
      feature: verdict.action === 'crisis' ? 'safety_event' : facts.mode,
      provider: 'none',
      model: 'canned_guard',
      tier: 'none',
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      costMicroUsd: 0,
      cacheStatus: 'canned_refusal',
      verified: null,
      escalated: false,
      ruleIds: verdict.ruleIds,
      policyVersion: facts.policyVersion,
      latencyMs: Date.now() - startedAt,
    });
    return {
      status: 200,
      ok: true,
      text: reply,
      cacheStatus: 'canned_refusal',
      verified: null,
      isAssisted: facts.isAssisted,
      allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel,
      maskedSecrets,
      ruleIds: verdict.ruleIds,
      policyVersion: facts.policyVersion,
    };
  }

  // Check runtime kill switches & daily spend circuit-breaker
  const flags = await repo.getRuntimeFlags();
  const todaySpend = await repo.getTodaySpendMicroUsd();
  const modeDisabled = !flags.globalEnabled || Boolean(flags.disabledModes[facts.mode]);
  const spendCapReached = todaySpend >= flags.dailySpendCapMicroUsd;

  // Free pre-generated hint path ($0) when available or when degraded
  if (
    facts.problemId &&
    facts.effectiveHintLevel <= 3 &&
    !maskedCode.maskedText.trim() &&
    !maskedLogs.maskedText.trim() &&
    (facts.mode === 'learn' || facts.mode === 'mastery')
  ) {
    const pregen = await repo.getPregeneratedHint(
      facts.problemId,
      facts.effectiveHintLevel as 0 | 1 | 2 | 3,
      facts.locale,
    );
    if (pregen) {
      const usage = await repo.recordUsage({
        userId: facts.userId,
        sessionId,
        feature: facts.mode,
        provider: 'none',
        model: 'pregenerated',
        tier: 'none',
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        costMicroUsd: 0,
        cacheStatus: 'pregenerated',
        verified: null,
        escalated: false,
        ruleIds: ['A2'],
        policyVersion: facts.policyVersion,
        latencyMs: Date.now() - startedAt,
      });
      input.onDelta?.(pregen.body);
      return {
        status: 200,
        ok: true,
        text: pregen.body,
        cacheStatus: 'pregenerated',
        verified: null,
        isAssisted: facts.isAssisted,
        allowedHintLevel: facts.allowedHintLevel,
        effectiveHintLevel: facts.effectiveHintLevel,
        maskedSecrets,
        ruleIds: ['A2'],
        policyVersion: facts.policyVersion,
        usageId: usage.id,
      };
    }
  }

  if (modeDisabled || spendCapReached || !router.hasAnyConfiguredProvider()) {
    // Degrade cleanly to pre-generated hint if problemId exists
    if (facts.problemId && facts.effectiveHintLevel <= 3) {
      const pregen = await repo.getPregeneratedHint(
        facts.problemId,
        facts.effectiveHintLevel as 0 | 1 | 2 | 3,
        facts.locale,
      );
      if (pregen) {
        input.onDelta?.(pregen.body);
        return {
          status: 200,
          ok: true,
          text: pregen.body,
          cacheStatus: 'pregenerated',
          verified: null,
          isAssisted: facts.isAssisted,
          allowedHintLevel: facts.allowedHintLevel,
          effectiveHintLevel: facts.effectiveHintLevel,
          maskedSecrets,
          ruleIds: ['A2'],
          policyVersion: facts.policyVersion,
          degraded: true,
        };
      }
    }

    return {
      status: 503,
      ok: false,
      text: 'Live AI coaching is temporarily paused. Pre-generated hints and standard compiler diagnostics remain available.',
      cacheStatus: 'canned_refusal',
      verified: null,
      isAssisted: facts.isAssisted,
      allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel,
      maskedSecrets,
      ruleIds: [],
      policyVersion: facts.policyVersion,
      degraded: true,
    };
  }

  // Step 4: Reserve credits atomically BEFORE exact cache/model call
  const creditCost = MODE_CREDIT_COSTS[facts.mode] ?? 1;
  const periodStart = currentBillingPeriodStart();
  const creditLimit = getCreditLimitForFacts(facts);

  if (!facts.isAuthenticated && creditLimit === 0) {
    return {
      status: 402,
      ok: false,
      text: 'Sign in to use live AI coaching credits. Pre-generated hints and documentation remain free.',
      cacheStatus: 'canned_refusal',
      verified: null,
      isAssisted: facts.isAssisted,
      allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel,
      maskedSecrets,
      ruleIds: [],
      policyVersion: facts.policyVersion,
    };
  }

  const reservation = await repo.reserveCreditsAtomic(facts.userId, periodStart, creditLimit, creditCost);
  if (!reservation.allowed) {
    return {
      status: 402,
      ok: false,
      text: `You've used all ${reservation.limit} AI credits for this period. Pre-generated problem hints remain available for free.`,
      cacheStatus: 'canned_refusal',
      verified: null,
      isAssisted: facts.isAssisted,
      allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel,
      maskedSecrets,
      ruleIds: [],
      policyVersion: facts.policyVersion,
      credits: {
        limit: reservation.limit,
        used: reservation.used,
        remaining: reservation.remaining,
      },
    };
  }

  // Step 5: Exact cache lookup (after credit reservation so hits are margin; refund only on vendor error)
  const key = computeExactCacheKey({
    facts,
    code: maskedCode.maskedText,
    userPrompt: maskedPrompt.maskedText,
    failureSignature: input.failureSignature,
  });

  const cached = await repo.getExactCache(key);
  if (cached && typeof cached.response?.text === 'string') {
    const cachedText = cached.response.text;
    const usage = await repo.recordUsage({
      userId: facts.userId,
      sessionId,
      feature: facts.mode,
      provider: 'none',
      model: 'exact_cache',
      tier: 'none',
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      costMicroUsd: 0,
      cacheStatus: 'exact_hit',
      verified: (cached.response.verified as boolean | null) ?? null,
      escalated: false,
      ruleIds: [],
      policyVersion: facts.policyVersion,
      latencyMs: Date.now() - startedAt,
    });
    input.onDelta?.(cachedText);
    return {
      status: 200,
      ok: true,
      text: cachedText,
      cacheStatus: 'exact_hit',
      verified: (cached.response.verified as boolean | null) ?? null,
      isAssisted: facts.isAssisted,
      allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel,
      maskedSecrets,
      ruleIds: [],
      policyVersion: facts.policyVersion,
      usageId: usage.id,
      credits: {
        limit: reservation.limit,
        used: reservation.used,
        remaining: reservation.remaining,
      },
    };
  }

  // Step 6-11: Single-flight deduplication + prompt build + router + output gate + usage ledger
  const flightKey = `${facts.userId}:${key}`;
  const existingFlight = inFlightRequests.get(flightKey);
  if (existingFlight) {
    const shared = await existingFlight;
    if (shared.text) input.onDelta?.(shared.text);
    return {
      ...shared,
      credits: {
        limit: reservation.limit,
        used: reservation.used,
        remaining: reservation.remaining,
      },
    };
  }

  const runPromise = (async (): Promise<AiPipelineResult> => {
    try {
      const built = buildContextPrompt({
        facts,
        problemStaticBrief: buildSanitizedProblemBrief(facts.problemId),
        userPrompt: maskedPrompt.maskedText,
        userCode: maskedCode.maskedText,
        logs: maskedLogs.maskedText,
        repoSlices: maskedRepo.maskedText,
        history: input.history,
      });

      const tier = selectTierForRequest(facts, maskedCode.maskedText.length);
      const reasoningEffort = selectReasoningEffort(facts.mode, tier);

      const genResult = await router.generateWithFailover({
        tier,
        systemStaticPrefix: built.systemStaticPrefix,
        problemStaticContext: built.problemStaticContext,
        dynamicMessages: built.dynamicMessages,
        maxOutputTokens: MODE_MAX_OUTPUT_TOKENS[facts.mode] ?? 450,
        reasoningEffort,
        signal: input.signal,
        onToken: input.onDelta,
      });

      const canaries = facts.problemId ? [makeCanaryToken(facts.problemId)] : [];
      const gateResult = runOutputGate(genResult.text, facts, { canaries });

      const firedRules: AiRuleId[] = gateResult.violations.map((v) => v.ruleId);
      const finalText = gateResult.ok
        ? gateResult.sanitizedText
        : gateResult.violations.some((v) => v.ruleId === 'A2')
        ? CANNED_REFUSALS.hint_cap
        : CANNED_REFUSALS.prompt_leak;

      if (gateResult.ok) {
        await repo.setExactCache(
          key,
          { text: finalText, verified: null },
          facts.policyVersion,
          24 * 60 * 60,
        );
      }

      const usage = await repo.recordUsage({
        userId: facts.userId,
        sessionId,
        feature: facts.mode,
        provider: genResult.provider,
        model: genResult.model,
        tier: genResult.tier,
        inputTokens: genResult.inputTokens,
        cachedInputTokens: genResult.cachedInputTokens,
        outputTokens: genResult.outputTokens,
        reasoningTokens: genResult.reasoningTokens,
        costMicroUsd: genResult.costMicroUsd,
        cacheStatus: 'miss',
        verified: null,
        escalated: false,
        ruleIds: firedRules,
        policyVersion: facts.policyVersion,
        latencyMs: Date.now() - startedAt,
      });

      return {
        status: 200,
        ok: true,
        text: finalText,
        cacheStatus: 'miss',
        verified: null,
        isAssisted: facts.isAssisted,
        allowedHintLevel: facts.allowedHintLevel,
        effectiveHintLevel: facts.effectiveHintLevel,
        maskedSecrets,
        ruleIds: firedRules,
        policyVersion: facts.policyVersion,
        usageId: usage.id,
        credits: {
          limit: reservation.limit,
          used: reservation.used,
          remaining: reservation.remaining,
        },
      };
    } catch (err) {
      // Always refund credits on vendor/network failure or abort
      await repo.refundCredits(facts.userId, periodStart, creditCost);
      throw err;
    } finally {
      inFlightRequests.delete(flightKey);
    }
  })();

  inFlightRequests.set(flightKey, runPromise);
  return await runPromise;
}
