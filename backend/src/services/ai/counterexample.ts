import { z } from 'zod';
import { findCatalogProblem, getEntryPoint, type CatalogProblem } from '../../data/questionCatalog.js';
import { BACKEND_LANGUAGES } from '../languageRegistry.js';
import { runTestCases } from '../onlineCompilerService.js';
import { maskSecretsAndPii } from './gates.js';
import type { ModelRouter } from './providers/router.js';
import type { SandboxRunnerFn } from './verifier.js';
import type { AiCounterexampleInsight, AiDryRunRow, ServerFacts } from './types.js';

const candidateSchema = z.object({
  candidates: z.array(z.object({
    input: z.string().min(1).max(400),
    rationale: z.string().min(1).max(240),
  })).min(1).max(6),
}).strict();

const explanationSchema = z.object({
  reason: z.string().min(1).max(420),
  dryRunRows: z.array(z.object({
    step: z.string().min(1).max(80),
    state: z.string().min(1).max(160),
    note: z.string().max(160).optional(),
  })).max(5).optional(),
}).strict();

export interface CounterexampleResult {
  text: string;
  verified: boolean;
  insight?: AiCounterexampleInsight;
  usageTokens: { inputTokens: number; cachedInputTokens: number; outputTokens: number; reasoningTokens: number; costMicroUsd: number };
}

function emptyUsage() {
  return { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0, costMicroUsd: 0 };
}

function resolveOracle(problem: CatalogProblem, preferredLanguage: string): { language: string; code: string } | null {
  const refs = problem.references;
  if (refs) {
    const preferred = refs[preferredLanguage as keyof typeof refs];
    if (preferred && Object.hasOwn(BACKEND_LANGUAGES, preferredLanguage)) {
      return { language: preferredLanguage, code: preferred };
    }
    for (const lang of ['python', 'javascript', 'typescript', 'java', 'cpp', 'go', 'rust', 'c'] as const) {
      const code = refs[lang];
      if (code && Object.hasOwn(BACKEND_LANGUAGES, lang)) {
        return { language: lang, code };
      }
    }
  }
  const editorialRef = problem.editorial?.referenceCode;
  if (editorialRef?.code && editorialRef.language) {
    const normLang = editorialRef.language.trim().toLowerCase();
    if (Object.hasOwn(BACKEND_LANGUAGES, normLang)) {
      return { language: normLang, code: editorialRef.code };
    }
  }
  return null;
}

/** Builds deterministic adversarial edge inputs from visible example shapes when LLM synthesis is unavailable. */
export function buildFallbackEdgeCandidates(problem: CatalogProblem, limit: number): Array<{ input: string; rationale: string }> {
  const visible = (problem.testCases ?? []).filter(t => !t.isHidden);
  const sample = visible[0]?.input ?? problem.examples?.[0]?.input ?? '';
  const candidates: Array<{ input: string; rationale: string }> = [];

  if (sample.includes('[')) {
    candidates.push({ input: sample.replace(/\[[^\]]*\]/, '[]'), rationale: 'Empty array boundary' });
    candidates.push({ input: sample.replace(/\[([^\]]+)\]/, (_, inner: string) => {
      const first = inner.split(',')[0]?.trim() || '0';
      return `[${first}]`;
    }), rationale: 'Single-element array boundary' });
    candidates.push({ input: sample.replace(/\[([^\]]+)\]/, (_, inner: string) => {
      const first = inner.split(',')[0]?.trim() || '1';
      return `[${first}, ${first}, ${first}]`;
    }), rationale: 'All-duplicate elements' });
  }
  if (/[-+]?\d+/.test(sample)) {
    candidates.push({ input: sample.replace(/[-+]?\d+/, '0'), rationale: 'Zero boundary value' });
  }
  for (const v of visible.slice(0, 2)) {
    candidates.push({ input: v.input, rationale: 'Visible baseline check' });
  }

  const seen = new Set<string>();
  return candidates.filter(c => {
    const key = c.input.trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
}

function isHiddenOfficialInput(problem: CatalogProblem, candidateInput: string): boolean {
  const normalized = candidateInput.replace(/\s+/g, '');
  return (problem.testCases ?? []).some(
    t => t.isHidden && t.input.replace(/\s+/g, '') === normalized,
  );
}

/**
 * Synthesizes candidate edge inputs, computes ground truth strictly server-side using the hidden oracle,
 * runs user code in the isolated sandbox, and returns only a verified failing counterexample (Rule N1/V1/N5).
 */
export async function synthesizeAndVerifyCounterexample(params: {
  facts: ServerFacts;
  userCode: string;
  router: ModelRouter;
  sandboxRunner?: SandboxRunnerFn;
  canRunSandbox: boolean;
  signal?: AbortSignal;
}): Promise<CounterexampleResult> {
  const { facts, userCode, router, sandboxRunner = runTestCases, canRunSandbox, signal } = params;
  const problem = facts.problemId ? findCatalogProblem(facts.problemId) : undefined;
  const language = facts.language || 'python';
  const usageTokens = emptyUsage();

  if (!problem || !userCode.trim() || !Object.hasOwn(BACKEND_LANGUAGES, language)) {
    return {
      text: 'Provide a non-empty solution in a supported language for this problem to test for edge-case counterexamples.',
      verified: false,
      usageTokens,
    };
  }

  const oracle = resolveOracle(problem, language);
  if (!canRunSandbox || !oracle) {
    return {
      text: 'Isolated sandbox verification is currently unavailable for this problem, so no counterexample can be verified.',
      verified: false,
      usageTokens,
    };
  }

  const batchDepth = facts.userPlan === 'pro' || facts.userPlan === 'premium' ? 5 : 3;
  let candidates: Array<{ input: string; rationale: string }> = [];

  if (router.hasAnyConfiguredProvider()) {
    try {
      const visible = (problem.testCases ?? []).filter(t => !t.isHidden).slice(0, 2)
        .map(t => `Input: ${t.input} -> Expected: ${t.expected}`).join('\n');
      const gen = await router.generateWithFailover({
        tier: facts.userPlan === 'pro' || facts.userPlan === 'premium' ? 'frontier' : 'mid',
        systemStaticPrefix: 'Generate small, valid edge-case test inputs matching the problem format. Never repeat example inputs verbatim if avoidable. Output JSON only.',
        dynamicMessages: [{
          role: 'user',
          content: `Problem: ${problem.title}\nConstraints:\n${problem.constraints.join('\n')}\nVisible examples:\n${visible}\nLearner code (${language}):\n${userCode.slice(0, 4000)}\nGenerate up to ${batchDepth} small inputs likely to expose boundary bugs.`,
        }],
        maxOutputTokens: 320,
        reasoningEffort: 'low',
        jsonSchema: {
          type: 'object',
          properties: {
            candidates: {
              type: 'array',
              items: {
                type: 'object',
                properties: { input: { type: 'string' }, rationale: { type: 'string' } },
                required: ['input', 'rationale'],
              },
            },
          },
          required: ['candidates'],
        },
        signal,
      });
      for (const k of Object.keys(usageTokens) as Array<keyof typeof usageTokens>) usageTokens[k] += gen[k];
      const parsed = candidateSchema.safeParse(JSON.parse(gen.text.trim()));
      if (parsed.success) candidates = parsed.data.candidates;
    } catch {
      // Deterministic edge synthesis handles offline/parse fallback cleanly.
    }
  }

  if (candidates.length === 0) {
    candidates = buildFallbackEdgeCandidates(problem, batchDepth);
  }

  const safeCandidates = candidates
    .filter(c => !isHiddenOfficialInput(problem, c.input) && maskSecretsAndPii(c.input).maskedSecrets.length === 0)
    .slice(0, batchDepth);

  if (safeCandidates.length === 0) {
    return {
      text: 'Could not synthesize a novel edge-case input within constraints. Try running the visible test cases first.',
      verified: false,
      usageTokens,
    };
  }

  const oracleTests = safeCandidates.map((c, idx) => ({
    caseNumber: idx + 1,
    input: c.input,
    expected: '',
    isHidden: false,
  }));

  let oracleRun;
  try {
    oracleRun = await sandboxRunner(oracle.language, oracle.code, oracleTests, {
      orderInvariant: problem.orderInvariant,
      functionNameHint: getEntryPoint(problem, oracle.language),
      isolatedOnly: true,
    });
  } catch {
    return {
      text: 'Sandbox verification failed to execute candidate inputs.',
      verified: false,
      usageTokens,
    };
  }

  if (oracleRun.executionUnavailable) {
    return {
      text: 'Isolated sandbox execution is temporarily unavailable, so no counterexample can be verified.',
      verified: false,
      usageTokens,
    };
  }

  const verifiedPairs = safeCandidates
    .map((candidate, idx) => {
      const evalCase = oracleRun.cases.find(c => c.caseNumber === idx + 1);
      if (!evalCase || evalCase.notRun || evalCase.stderr || !evalCase.actual) return null;
      return { candidate, expected: evalCase.actual };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (verifiedPairs.length === 0) {
    return {
      text: 'No valid edge-case inputs could be verified against problem constraints.',
      verified: false,
      usageTokens,
    };
  }

  const userRun = await sandboxRunner(
    language,
    userCode,
    verifiedPairs.map((pair, idx) => ({
      caseNumber: idx + 1,
      input: pair.candidate.input,
      expected: pair.expected,
      isHidden: false,
    })),
    {
      orderInvariant: problem.orderInvariant,
      functionNameHint: getEntryPoint(problem, language),
      isolatedOnly: true,
    },
  );

  if (userRun.executionUnavailable) {
    return {
      text: 'Isolated sandbox execution is temporarily unavailable, so no counterexample can be verified.',
      verified: false,
      usageTokens,
    };
  }

  const failingCases = userRun.cases
    .map((resultCase, idx) => ({ resultCase, pair: verifiedPairs[idx] }))
    .filter(item => item.pair && !item.resultCase.passed && !item.resultCase.notRun);

  if (failingCases.length === 0) {
    return {
      text: `Tested ${verifiedPairs.length} synthesized edge cases in the isolated sandbox and your solution passed all of them. Submit to evaluate against the full official suite.`,
      verified: true,
      usageTokens,
    };
  }

  // Choose the shortest/cleanest failing input as the minimal counterexample.
  failingCases.sort((a, b) => a.pair.candidate.input.length - b.pair.candidate.input.length);
  const chosen = failingCases[0];
  const inputText = chosen.pair.candidate.input;
  const expectedText = chosen.pair.expected;
  const actualText = chosen.resultCase.stderr
    ? `Error: ${chosen.resultCase.stderr.slice(0, 140)}`
    : chosen.resultCase.actual || '(empty output)';

  let reason = `${chosen.pair.candidate.rationale}: your code produced ${actualText} instead of ${expectedText}.`;
  let dryRunRows: AiDryRunRow[] = [
    { step: 'Input', state: inputText, note: chosen.pair.candidate.rationale },
    { step: 'Your output', state: actualText },
    { step: 'Expected', state: expectedText, note: 'Verified in isolated sandbox' },
  ];

  if (router.hasAnyConfiguredProvider()) {
    try {
      const explain = await router.generateWithFailover({
        tier: facts.userPlan === 'pro' || facts.userPlan === 'premium' ? 'frontier' : 'mid',
        systemStaticPrefix: 'Explain briefly why the verified failing input breaks the learner code without revealing any reference solution. Return JSON with reason and up to 4 dryRunRows.',
        dynamicMessages: [{
          role: 'user',
          content: `Problem: ${problem.title}\nVerified failing input: ${inputText}\nExpected: ${expectedText}\nActual: ${actualText}\nLearner code (${language}):\n${userCode.slice(0, 4000)}`,
        }],
        maxOutputTokens: 280,
        reasoningEffort: 'low',
        jsonSchema: {
          type: 'object',
          properties: {
            reason: { type: 'string' },
            dryRunRows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  step: { type: 'string' },
                  state: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['step', 'state'],
              },
            },
          },
          required: ['reason'],
        },
        signal,
      });
      for (const k of Object.keys(usageTokens) as Array<keyof typeof usageTokens>) usageTokens[k] += explain[k];
      const parsedExplain = explanationSchema.safeParse(JSON.parse(explain.text.trim()));
      if (parsedExplain.success) {
        reason = maskSecretsAndPii(parsedExplain.data.reason).maskedText;
        if (parsedExplain.data.dryRunRows?.length) {
          dryRunRows = parsedExplain.data.dryRunRows.map(row => ({
            step: maskSecretsAndPii(row.step).maskedText,
            state: maskSecretsAndPii(row.state).maskedText,
            note: row.note ? maskSecretsAndPii(row.note).maskedText : undefined,
          }));
        }
      }
    } catch {
      // Keep deterministic dryRunRows when explanation synthesis is unavailable.
    }
  }

  return {
    text: `Verified counterexample found: on input \`${inputText}\`, your code returned \`${actualText}\` instead of \`${expectedText}\`.\n\n${reason}`,
    verified: true,
    insight: {
      input: inputText,
      expected: expectedText,
      actual: actualText,
      reason,
      verified: true,
      dryRunRows,
    },
    usageTokens,
  };
}
