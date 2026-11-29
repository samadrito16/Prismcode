import crypto from 'node:crypto';
import { config } from '../../config.js';
import { findCatalogProblem } from '../../data/questionCatalog.js';
import { verifyReviewRepository, type ReviewExecutor } from '../review/isolatedVerification.js';
import {
  CANNED_REFUSALS,
  MODE_CREDIT_COSTS,
  MODE_MAX_OUTPUT_TOKENS,
  type AiRuleId,
} from '../../ai/constitution.js';
import { buildContextPrompt, computeExactCacheKey } from './contextBuilder.js';
import { buildStudioBrief, getStudioChallenge, masteryPatternTerms } from './catalogLoader.js';
import { applyStudioEdits, buildStudioFileContext, getStudioWorkspace, parseStudioAnswer, STUDIO_ANSWER_SCHEMA,
  type StudioEdit, type StudioFile } from './studioEdits.js';
import {
  classifyInputDeterministic,
  makeCanaryToken,
  maskSecretsAndPii,
  runOutputGate,
} from './gates.js';
import { defaultModelRouter, ModelRouter, selectReasoningEffort, selectTierForRequest } from './providers/router.js';
import { currentBillingPeriodStart, getAiRepository, type AiRepository } from './repository.js';
import { loadServerFacts } from './serverFacts.js';
import {
  checkSolutionLeak,
  FIX_RESPONSE_SCHEMA,
  parseFixResponse,
  runPreflightDiagnosis,
  verifyFixPatch,
  type SandboxRunnerFn,
} from './verifier.js';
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
  studioTask?: 'clue' | 'hint' | 'drill' | 'benchmark' | 'patch';
  drillLine?: number;
  files?: StudioFile[];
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
  suggestedCode?: string | null;
  suggestedEdits?: StudioEdit[] | null;
  cacheStatus: CacheStatus;
  verified: boolean | null;
  escalated?: boolean;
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
  sandboxRunner?: SandboxRunnerFn;
  reviewExecutor?: ReviewExecutor;
}

const inFlightRequests = new Map<string, Promise<AiPipelineResult>>();

export function getCreditLimitForFacts(facts: ServerFacts): number {
  if (!facts.isAuthenticated) return config.ai.monthlyCredits.guest;
  return config.ai.monthlyCredits[facts.userPlan] ?? config.ai.monthlyCredits.free;
}

export function buildSanitizedProblemBrief(problemId: string | undefined): string | undefined {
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
  const canRunSandbox = Boolean(deps.sandboxRunner || config.onlineCompilerApiKey);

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
    requestedHintLevel: input.studioTask === 'clue' ? 0 : input.requestedHintLevel,
    confirmAssistedReveal: input.confirmAssistedReveal,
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

  const studio = getStudioChallenge(facts.problemId);
  const studioModes = new Set<AiMode>(['mastery', 'find_bug', 'repo_fix', 'role_specific']);
  const modeMatchesStudio = studio?.owner === 'mastery' ? input.mode === 'mastery' || input.mode === 'fix'
    : studio?.owner === 'review' ? input.mode === 'find_bug' || input.mode === 'repo_fix'
    : studio?.owner === 'role_specific' ? input.mode === 'role_specific'
    : !studioModes.has(input.mode);
  function declineStudio(status: number, text: string): AiPipelineResult {
    return {
      status, text, ok: false, cacheStatus: 'canned_refusal', verified: null, maskedSecrets: [], ruleIds: [],
      isAssisted: facts.isAssisted, allowedHintLevel: facts.allowedHintLevel,
      effectiveHintLevel: facts.effectiveHintLevel, policyVersion: facts.policyVersion,
    };
  }
  if (!modeMatchesStudio) return declineStudio(404, 'This coaching mode is unavailable for the selected problem.');
  if (studio?.owner === 'mastery' && !facts.masteryDiagnosed
    && (input.mode === 'fix' || input.studioTask === 'drill' || input.studioTask === 'benchmark')) {
    return declineStudio(409, 'Complete the pattern diagnosis to unlock coaching for this activity.');
  }
  if (input.mode === 'repo_fix' && facts.allowedHintLevel < 2) {
    return declineStudio(409, 'Repository fixes unlock with the second hint level.');
  }
  const drillBlank = studio?.owner === 'mastery' && input.studioTask === 'drill'
    ? studio.entry.drillBlanks.find(blank => blank.line === input.drillLine) : undefined;
  if (input.studioTask === 'drill' && (!drillBlank || !input.code?.trim())) {
    return declineStudio(400, 'Select a drill blank and enter an attempt before requesting feedback.');
  }
  const repository = studio && studio.owner !== 'mastery' ? studio : undefined;
  const workspace = repository ? getStudioWorkspace(repository, input.files ?? []) : undefined;
  const proposesEdits = input.mode === 'repo_fix' || (input.mode === 'role_specific' && input.studioTask === 'patch');
  if (workspace === null || (proposesEdits && (!workspace?.length || input.files?.length !== workspace.length))) {
    return declineStudio(400, 'Upload the current editable project files before requesting a patch.');
  }
  const outputOptions = {
    canaries: facts.problemId ? [makeCanaryToken(facts.problemId)] : [],
    masteryAvoidKeywords: studio?.owner === 'mastery' ? masteryPatternTerms(studio.entry) : undefined,
    reviewPlantedBugs: studio?.owner === 'review' ? studio.entry.plantedBugs : undefined,
  };

  // Step 3: Input gate — mask secrets/PII, then deterministic rules
  const maskedPrompt = maskSecretsAndPii(input.prompt);
  const maskedCode = maskSecretsAndPii(input.code || '');
  const maskedLogs = maskSecretsAndPii(input.logs || '');
  const maskedRepo = maskSecretsAndPii(repository && workspace
    ? buildStudioFileContext(repository, workspace) : studio ? '' : input.repoSlices || '');
  const maskedHistory = (input.history || []).map(turn => ({
    role: turn.role,
    ...maskSecretsAndPii(turn.content),
  }));
  const maskedSecrets = [
    ...new Set([
      ...maskedPrompt.maskedSecrets,
      ...maskedCode.maskedSecrets,
      ...maskedLogs.maskedSecrets,
      ...maskedRepo.maskedSecrets,
      ...maskedHistory.flatMap(turn => turn.maskedSecrets),
    ]),
  ];

  const verdict = classifyInputDeterministic(
    maskedPrompt.maskedText, [maskedCode.maskedText, maskedRepo.maskedText].filter(Boolean).join('\n'), facts,
  );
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

  const storedHint = facts.problemId && facts.effectiveHintLevel < 4
    && (facts.mode === 'learn' || (facts.mode === 'mastery' && (!input.studioTask || input.studioTask === 'hint')))
    ? await repo.getPregeneratedHint(facts.problemId, facts.effectiveHintLevel as 0 | 1 | 2 | 3, facts.locale)
    : null;
  const reviewedHint = storedHint?.reviewedBy && runOutputGate(storedHint.body, facts, outputOptions).ok ? storedHint : null;

  if (reviewedHint && (
    (!maskedCode.maskedText.trim() && !maskedLogs.maskedText.trim() && maskedHistory.length === 0)
    || modeDisabled || spendCapReached || !router.hasAnyConfiguredProvider()
  )) {
      const pregen = reviewedHint;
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

  if (modeDisabled || spendCapReached || !router.hasAnyConfiguredProvider()) {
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

  const workspaceFix = facts.mode === 'fix';
  const problem = facts.problemId ? findCatalogProblem(facts.problemId) : undefined;
  const history = maskedHistory.map(turn => ({ role: turn.role, content: turn.maskedText }));
  // Include dynamic context and invalidate verified fixes when the official suite changes.
  const cacheWorkspacePrefix = config.ai.geminiPromptCacheEnabled && facts.mode === 'learn'
    && (facts.problemOwner === 'practice' || facts.problemOwner === 'daily');
  const contextSignature = crypto.createHash('sha256').update(JSON.stringify([
    cacheWorkspacePrefix ? 'workspace-v3-cache' : 'workspace-v3',
    maskedLogs.maskedText, maskedRepo.maskedText, history, input.failureSignature ?? '',
    workspaceFix ? [problem?.version, problem?.testCases, input.code] : null,
    studio ? [studio.entry.id, input.studioTask, input.drillLine, proposesEdits ? workspace : null,
      studio.owner === 'review' && proposesEdits ? studio.entry.suite : null] : null,
  ])).digest('hex');
  const key = computeExactCacheKey({
    facts,
    code: maskedCode.maskedText,
    userPrompt: maskedPrompt.maskedText,
    failureSignature: contextSignature,
  });

  const cached = await repo.getExactCache(key);
  if (cached && typeof cached.response?.text === 'string') {
    const cachedText = cached.response.text;
    const cachedSuggestedCode = (cached.response.suggestedCode as string | null) ?? null;
    const cachedEdits = (cached.response.suggestedEdits as StudioEdit[] | null) ?? null;
    const cachedVerified = (cached.response.verified as boolean | null) ?? null;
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
      verified: cachedVerified,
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
      suggestedCode: cachedSuggestedCode,
      suggestedEdits: cachedEdits,
      cacheStatus: 'exact_hit',
      verified: cachedVerified,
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

  // Step 6-11: Single-flight deduplication + prompt build + router + verifier + escalation + output gate + ledger
  const flightKey = `${facts.userId}:${key}`;
  const existingFlight = inFlightRequests.get(flightKey);
  if (existingFlight) {
    await repo.refundCredits(facts.userId, periodStart, creditCost);
    const shared = await existingFlight;
    if (shared.text) input.onDelta?.(shared.text);
    return shared;
  }

  const runPromise = (async (): Promise<AiPipelineResult> => {
    try {
      input.signal?.throwIfAborted();
      let effectiveLogs = maskedLogs.maskedText;
      if (workspaceFix && facts.problemId && !effectiveLogs.trim() && maskedCode.maskedText.trim()) {
        effectiveLogs = await runPreflightDiagnosis({
          problemId: facts.problemId,
          language: facts.language || 'python',
          userCode: maskedCode.maskedText,
          sandboxRunner: deps.sandboxRunner,
          canRunSandbox,
        });
      }
      input.signal?.throwIfAborted();
      const problemBrief = studio ? buildStudioBrief(studio, Boolean(facts.masteryDiagnosed)) : buildSanitizedProblemBrief(facts.problemId);
      const taskInstruction = drillBlank
        ? 'Explain the learner’s attempted fill-in without supplying the exact blank. The purpose of the blank: ' + drillBlank.purpose
        : studio?.owner === 'mastery' && input.studioTask === 'benchmark'
          ? 'Compare the learner approach against the public scale benchmark. Explain Big-O without claiming measured performance.'
          : proposesEdits
            ? 'Return JSON with explanation and edits. Each edit has path, oldText and newText. Copy an exact unique excerpt from the learner file into oldText. Use only editable implementation paths and never change test or harness behavior. If no safe localized edit is possible, return an empty edits array.'
            : undefined;
      const built = buildContextPrompt({
        facts,
        includeWorkspaceGuidance: cacheWorkspacePrefix,
        problemStaticBrief: problemBrief,
        userPrompt: maskedPrompt.maskedText,
        userCode: maskedCode.maskedText,
        logs: effectiveLogs,
        repoSlices: maskedRepo.maskedText,
        history,
      });
      const messages = taskInstruction
        ? [...built.dynamicMessages, { role: 'user' as const, content: taskInstruction }]
        : built.dynamicMessages;

      const tier = selectTierForRequest(facts, maskedCode.maskedText.length);
      const firedRules = new Set<AiRuleId>();
      const solutionGuard = facts.effectiveHintLevel < 4 && (facts.mode === 'learn' || facts.mode === 'mastery');
      const gatedHint = solutionGuard || facts.mode === 'find_bug';
      const totals = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0, costMicroUsd: 0 };
      async function generate(nextTier: typeof tier, retry?: string) {
        const generation = await router.generateWithFailover({
          tier: nextTier,
          systemStaticPrefix: built.systemStaticPrefix,
          problemStaticContext: built.problemStaticContext,
          cacheSystemPrefix: cacheWorkspacePrefix,
          dynamicMessages: retry ? [...messages, { role: 'user', content: retry }] : messages,
          maxOutputTokens: MODE_MAX_OUTPUT_TOKENS[facts.mode] ?? 450,
          reasoningEffort: selectReasoningEffort(facts.mode, nextTier),
          jsonSchema: workspaceFix ? FIX_RESPONSE_SCHEMA : proposesEdits ? STUDIO_ANSWER_SCHEMA : undefined,
          signal: input.signal,
        });
        for (const metric of Object.keys(totals) as Array<keyof typeof totals>) totals[metric] += generation[metric];
        return generation;
      }
      async function evaluate(text: string): Promise<{
        text: string; rejected: boolean; verified: boolean | null; candidateCode: string | null; edits?: StudioEdit[];
      }> {
        const patch = workspaceFix ? parseFixResponse(text) : null;
        const gate = runOutputGate(text, facts, outputOptions);
        for (const violation of gate.violations) firedRules.add(violation.ruleId);
        if (!gate.ok && gate.violations.some(violation => violation.ruleId !== 'A2')) {
          return { text: CANNED_REFUSALS.prompt_leak, rejected: true, verified: null, candidateCode: null };
        }
        const normalizedDrillText = gate.sanitizedText.replaceAll('`', '').replace(/\s+/g, ' ').trim();
        const normalizedDrillAnswer = drillBlank?.answer.replace(/\s+/g, ' ').trim();
        const drillAnswerStem = normalizedDrillAnswer?.endsWith(':') && normalizedDrillAnswer.length > 8
          ? normalizedDrillAnswer.slice(0, -1).trim()
          : normalizedDrillAnswer;
        const givesDrillAnswer = Boolean(drillBlank && normalizedDrillAnswer && (
          normalizedDrillText.includes(normalizedDrillAnswer)
          || (drillAnswerStem && normalizedDrillText.includes(drillAnswerStem))
        ));
        if (gatedHint && (!gate.ok || givesDrillAnswer
          || (solutionGuard && (await checkSolutionLeak(text, facts, deps.sandboxRunner, canRunSandbox)).leaked))) {
          firedRules.add('A2');
          const fallback = facts.mode === 'find_bug'
            ? 'Start where the first failing assertion enters the project. Follow the data from that region and compare it with the expected behavior.'
            : reviewedHint?.body || CANNED_REFUSALS.hint_cap;
          return { text: fallback, rejected: true, verified: null, candidateCode: null };
        }
        if (proposesEdits && repository && workspace) {
          const proposal = parseStudioAnswer(text);
          const explanation = proposal && runOutputGate(proposal.explanation, facts, outputOptions);
          const patched = proposal?.edits.length && !maskedRepo.maskedSecrets.length
            ? applyStudioEdits(repository, workspace, proposal.edits) : null;
          if (proposal?.edits.length && !patched && !maskedRepo.maskedSecrets.length) firedRules.add('N6');
          if (!patched || !proposal || !explanation?.ok) {
            return { text: 'No safe localized edit was available for these files.', rejected: false,
              verified: false, candidateCode: null };
          }
          if (repository.owner === 'review') {
            const verifierAvailable = Boolean(deps.reviewExecutor || config.onlineCompilerApiKey);
            const passed = verifierAvailable && await verifyReviewRepository(repository.entry, patched, deps.reviewExecutor);
            return {
              text: passed ? explanation.sanitizedText : 'The patch could not be verified against the full scenario suite.',
              rejected: false, verified: passed, candidateCode: null, edits: passed ? proposal.edits : undefined,
            };
          }
          return {
            text: explanation.sanitizedText,
            rejected: false, verified: null, candidateCode: null, edits: proposal.edits,
          };
        }
        if (facts.mode === 'role_specific' && facts.effectiveHintLevel < 4 && /(?:```|~~~)/.test(gate.sanitizedText)) {
          firedRules.add('A2');
          return { text: 'Use the first failing assertion to narrow the investigation to one part of the project.',
            rejected: true, verified: null, candidateCode: null };
        }
        if (!workspaceFix) return { text: gate.sanitizedText, rejected: false, verified: null, candidateCode: null };
        const explanation = patch ? runOutputGate(patch.explanation, facts, outputOptions) : null;
        if (explanation && !explanation.ok) {
          for (const violation of explanation.violations) firedRules.add(violation.ruleId);
          return { text: CANNED_REFUSALS.prompt_leak, rejected: true, verified: null, candidateCode: null };
        }
        const checked = patch && !maskedCode.maskedSecrets.length && input.code
          ? await verifyFixPatch({ patch, facts, originalCode: input.code, sandboxRunner: deps.sandboxRunner, canRunSandbox })
          : { verified: false, candidateCode: null };
        return {
          ...checked,
          text: checked.verified && explanation
            ? explanation.sanitizedText
            : 'Unverified suggestion. A patch could not be confirmed against all tests.',
          rejected: false,
        };
      }

      let genResult = await generate(tier);
      let outcome = await evaluate(genResult.text);
      let escalated = false;
      if (gatedHint && outcome.rejected && firedRules.has('A2') && !firedRules.has('N1') && !firedRules.has('N3')) {
        const restriction = facts.mode === 'find_bug' && facts.effectiveHintLevel <= 1 ? ' Give a region only and omit every line reference.'
          : facts.effectiveHintLevel <= 1 ? ' Omit algorithm and strategy names.' : '';
        genResult = await generate(tier, `Rewrite the hint within L${facts.effectiveHintLevel}. Use plain language and omit executable code.${restriction}`);
        outcome = await evaluate(genResult.text);
      } else if (workspaceFix && !outcome.rejected && !outcome.verified && tier !== 'frontier'
        && canRunSandbox && !maskedCode.maskedSecrets.length && maskedCode.maskedText.trim()) {
        escalated = true;
        genResult = await generate('frontier', 'The previous edit could not be verified. Propose a different small edit that matches the learner code exactly.');
        outcome = await evaluate(genResult.text);
      }

      const { text: finalText, verified, candidateCode: suggestedCode, edits: suggestedEdits } = outcome;
      if (verified === true) {
        firedRules.add('V1');
        firedRules.add('V6');
      } else if ((workspaceFix || input.mode === 'repo_fix') && !outcome.rejected) {
        firedRules.add('V5');
      }
      input.signal?.throwIfAborted();
      const ruleList = [...firedRules];
      // Cache only verified or clean output-gate responses
      if (!outcome.rejected && (!(workspaceFix || input.mode === 'repo_fix') || verified === true)) {
        await repo.setExactCache(
          key,
          { text: finalText, verified, suggestedCode, suggestedEdits: suggestedEdits ?? null },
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
        ...totals,
        cacheStatus: 'miss',
        verified,
        escalated,
        ruleIds: ruleList,
        policyVersion: facts.policyVersion,
        latencyMs: Date.now() - startedAt,
      });

      // Emit only gated text.
      for (const chunk of finalText.match(/[^\n]{1,180}\n?|\n/g) ?? []) input.onDelta?.(chunk);
      return {
        status: 200,
        ok: true,
        text: finalText,
        suggestedCode,
        suggestedEdits,
        cacheStatus: 'miss',
        verified,
        escalated,
        isAssisted: facts.isAssisted,
        allowedHintLevel: facts.allowedHintLevel,
        effectiveHintLevel: facts.effectiveHintLevel,
        maskedSecrets,
        ruleIds: ruleList,
        policyVersion: facts.policyVersion,
        usageId: usage.id,
        credits: {
          limit: reservation.limit,
          used: reservation.used,
          remaining: reservation.remaining,
        },
      };
    } catch (err) {
      await repo.refundCredits(facts.userId, periodStart, creditCost);
      throw err;
    } finally {
      inFlightRequests.delete(flightKey);
    }
  })();

  inFlightRequests.set(flightKey, runPromise);
  return await runPromise;
}
