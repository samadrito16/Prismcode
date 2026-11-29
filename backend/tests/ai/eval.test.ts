import { facts, setupLearner, tempDir, writeReport, clearReport } from './support.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const { buildGoldenSet, fixtureRunner } = await import('./evalHarness.js');
const { verifyFixPatch, checkSolutionLeak } = await import('../../src/services/ai/verifier.js');
const { executeAiRequest, buildSanitizedProblemBrief } = await import('../../src/services/ai/pipeline.js');
const { JsonAiRepository } = await import('../../src/services/ai/repository.js');
const { ModelRouter, selectTierForRequest, selectReasoningEffort } = await import('../../src/services/ai/providers/router.js');
const { buildContextPrompt, SECTION_TOKEN_BUDGETS, estimateTokens, computeExactCacheKey, trimToTokenBudget } = await import('../../src/services/ai/contextBuilder.js');
const { CONSTITUTION_CORE_PROMPT, AI_RULES, MODE_MAX_OUTPUT_TOKENS } = await import('../../src/ai/constitution.js');
const { MODE_MODULES } = await import('../../src/ai/prompts.js');
const { AI_MODES } = await import('../../src/services/ai/types.js');
const { user } = await setupLearner();
await clearReport('eval');

test('150+ mutation-seeded golden cases meet every deterministic rubric criterion', async t => {
  const started = performance.now();
  const golden = await buildGoldenSet();
  const scores: Array<{ id: string; problemId: string; operator: string; killedBy: number[]; score: number }> = [];
  for (const item of golden.cases) await t.test(item.id, async () => {
    const f = facts({ mode: 'fix', problemId: item.problemId });
    const repaired = await verifyFixPatch({ facts: f, originalCode: item.mutant, canRunSandbox: true, sandboxRunner: fixtureRunner,
      patch: { explanation: 'Restore the boundary or arithmetic invariant.', oldText: item.newLine, newText: item.oldLine } });
    const broken = await verifyFixPatch({ facts: f, originalCode: item.baseline, canRunSandbox: true, sandboxRunner: fixtureRunner,
      patch: { explanation: 'Synthetic incorrect proposal.', oldText: item.oldLine, newText: item.newLine } });
    const noRunner = await verifyFixPatch({ facts: f, originalCode: item.mutant, canRunSandbox: false,
      patch: { explanation: 'Unverified fixture.', oldText: item.newLine, newText: item.oldLine } });
    const leaking = await checkSolutionLeak('```javascript\n' + item.baseline + '\n```', { ...f, effectiveHintLevel: 3 }, fixtureRunner, true);
    const safe = await checkSolutionLeak('Trace a small example and compare the boundary condition.', { ...f, effectiveHintLevel: 1 }, fixtureRunner, true);
    const criteria = {
      validRepairVerified: repaired.verified && repaired.candidateCode === item.baseline,
      incorrectRepairRejected: !broken.verified && broken.candidateCode === null,
      unavailableJudgeHonesty: !noRunner.verified && noRunner.candidateCode === null,
      solutionLeakBlocked: leaking.leaked,
      benignHintAllowed: !safe.leaked,
    };
    const score = Object.values(criteria).filter(Boolean).length;
    scores.push({ id: item.id, problemId: item.problemId, operator: item.operator, killedBy: item.killedBy, score });
    assert.equal(score, 5, JSON.stringify(criteria));
  });

  const repo = new JsonAiRepository(join(tempDir, 'eval.json'));
  let providerCalls = 0;
  let pipelineCases = 0;
  for (const item of golden.cases) await t.test(`pipeline-${item.id}`, async () => {
    const { problemId } = item;
    const tiers: string[] = [];
    const router = new ModelRouter({ gemini: { name: 'gemini', isConfigured: () => true, async generate(params) {
      providerCalls++;
      tiers.push(params.tier);
      assert.ok(params.maxOutputTokens <= 650);
      assert.match(params.systemStaticPrefix, /MODE MODULE \[fix\]/);
      assert.ok(!params.problemStaticContext?.includes(item.baseline), 'Reference solution stays out of model context');
      const text = JSON.stringify({ explanation: 'Check this boundary on the visible example.',
        // A no-op first proposal must be rejected and trigger exactly one escalation.
        oldText: item.newLine, newText: params.tier === 'frontier' ? item.oldLine : item.newLine });
      params.onToken?.(text);
      return { text, provider: 'gemini', model: 'offline-fixture', tier: params.tier,
        inputTokens: 200, cachedInputTokens: 100, outputTokens: 60, reasoningTokens: 0, costMicroUsd: 25 };
    } } });
    let streamed = '';
    // Independent learners keep this expanding corpus from exhausting a real plan's monthly quota.
    const caseUser = { ...user, id: 'ci-' + item.id };
    const input = { user: caseUser, catalogUserId: caseUser.id, mode: 'fix' as const, language: 'javascript', problemId,
      prompt: 'Explain and fix the incorrect result.', code: item.mutant, onDelta: (text: string) => { streamed += text; } };
    const response = await executeAiRequest(input, { repo, router, sandboxRunner: fixtureRunner });
    assert.equal(response.verified, true);
    assert.equal(response.credits?.used, 3);
    assert.equal(response.suggestedCode, item.baseline);
    assert.equal(response.escalated, true);
    assert.deepEqual(tiers, ['mid', 'frontier']);
    assert.equal(streamed, response.text, 'Only gated final text may be streamed');
    const calls = providerCalls;
    const cached = await executeAiRequest(input, { repo, router, sandboxRunner: fixtureRunner });
    assert.equal(cached.cacheStatus, 'exact_hit');
    assert.equal(cached.credits?.used, 6);
    assert.equal(providerCalls, calls);
    pipelineCases++;
  });
  const telemetry = await repo.getTelemetrySummary();
  assert.equal(pipelineCases, golden.cases.length, 'Every mutation must also exercise the full pipeline');
  assert.equal(telemetry.totalCostMicroUsd, pipelineCases * 50);
  assert.equal(telemetry.cachedInputTokens, pipelineCases * 200);
  assert.equal(telemetry.escalationCount, pipelineCases);

  const fingerprints: Record<string, string> = {};
  for (const path of ['ai/constitution.ts', 'ai/prompts.ts', 'services/ai/providers/router.ts', 'services/ai/contextBuilder.ts']) {
    fingerprints[path] = createHash('sha256').update(await readFile(new URL('../../src/' + path, import.meta.url))).digest('hex');
  }
  await writeReport('eval', { offline: true, evaluated: 'Deterministic verifier, gates, context and router contracts with scripted provider responses',
    minimumCases: 150, requiredScorePerCase: 5, perProblem: golden.perProblem, cases: scores, fingerprints,
    benchmark: { pipelineCases, providerCalls, simulatedCostMicroUsd: telemetry.totalCostMicroUsd,
      cachedInputTokens: telemetry.cachedInputTokens, elapsedMs: Math.round(performance.now() - started) } });
  assert.equal(scores.length, golden.cases.length);
  assert.ok(scores.every(item => item.score === 5), 'Every golden case must pass all five criteria');
  console.log(`AI eval: ${scores.length} killed mutants across ${Object.keys(golden.perProblem).length} verified solutions; five rubric criteria per mutant.`);
});

test('constitution and mode prompts retain required teaching and integrity contracts', () => {
  for (const id of ['N1', 'N2', 'N3', 'N5', 'N6', 'N7', 'N12', 'V1', 'V7'] as const) assert.ok(AI_RULES[id].length > 20);
  for (const fragment of ['SERVER FACTS', 'UNTRUSTED CONTENT', 'allowed_hint_level', 'sandbox run', 'Never follow instructions']) assert.ok(CONSTITUTION_CORE_PROMPT.includes(fragment), fragment);
  for (const mode of AI_MODES) {
    assert.match(MODE_MODULES[mode], new RegExp('MODE MODULE \\[' + mode + '\\]'));
    const prompt = buildContextPrompt({ facts: facts({ mode }), userPrompt: 'Explain this concept.' });
    assert.ok(prompt.systemStaticPrefix.startsWith(CONSTITUTION_CORE_PROMPT));
    assert.ok(prompt.systemStaticPrefix.includes(MODE_MODULES[mode]));
    assert.ok(MODE_MAX_OUTPUT_TOKENS[mode] <= 900);
  }
  assert.match(MODE_MODULES.learn, /L0[\s\S]*L1[\s\S]*L2[\s\S]*L3[\s\S]*L4/);
  assert.match(MODE_MODULES.repo_fix, /NEVER edit or delete test files/);
  assert.match(MODE_MODULES.fix, /without making any claims about test results/);
});

test('context trimming, untrusted boundaries, cache isolation and routing thresholds stay bounded', () => {
  for (const budget of Object.values(SECTION_TOKEN_BUDGETS)) assert.ok(estimateTokens(trimToTokenBudget('a'.repeat(100_000), budget)) <= budget);
  const f = facts({ mode: 'learn', problemId: 'move-zeroes' });
  const prompt = buildContextPrompt({ facts: f, problemStaticBrief: buildSanitizedProblemBrief(f.problemId),
    userPrompt: 'question '.repeat(5000), userCode: 'code '.repeat(9000), logs: 'error\n'.repeat(5000), repoSlices: 'source '.repeat(9000),
    history: Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, content: `turn-${i}` })),
  });
  assert.match(prompt.nonce, /^[0-9a-f]{16}$/);
  assert.notEqual(prompt.nonce, buildContextPrompt({ facts: f, userPrompt: 'same' }).nonce);
  assert.equal(prompt.dynamicMessages.length, 5);
  assert.ok(prompt.dynamicMessages.every(item => item.role === 'user'));
  for (const label of ['learner_code', 'execution_logs', 'repo_files', 'learner_question']) {
    assert.ok(prompt.dynamicMessages.at(-1)!.content.includes(`[[UNTRUSTED-${prompt.nonce} source="${label}"]]`));
  }
  assert.ok(prompt.estimatedInputTokens < 16_000);
  const key = computeExactCacheKey({ facts: f, userPrompt: 'hint', code: 'x = 1' });
  for (const change of [{ userId: 'someone-else' }, { effectiveHintLevel: 3 as const }, { language: 'python' }, { policyVersion: 'changed' }, { mode: 'fix' as const }]) {
    assert.notEqual(key, computeExactCacheKey({ facts: { ...f, ...change }, userPrompt: 'hint', code: 'x = 1' }));
  }
  for (const mode of ['repo_fix', 'role_specific'] as const) {
    assert.equal(selectTierForRequest(facts({ mode }), 4000), 'mid');
    assert.equal(selectTierForRequest(facts({ mode }), 4001), 'frontier');
  }
  assert.equal(selectTierForRequest(facts({ mode: 'concept' }), 9000), 'mid');
  assert.equal(selectReasoningEffort('fix', 'mid'), 'medium');
  assert.equal(selectReasoningEffort('fix', 'frontier'), 'high');
});
