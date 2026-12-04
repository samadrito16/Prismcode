import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';

const scratch = await mkdtemp(join(tmpdir(), 'prismcode-ai-phase5-'));
Object.assign(process.env, {
  DB_PATH: join(scratch, 'db.json'), AI_STORE_PATH: join(scratch, 'ai.json'),
  DATABASE_URL: '', GEMINI_API_KEY: '', ANTHROPIC_API_KEY: '', ONLINECOMPILER_API_KEY: '',
  AI_PRIMARY_PROVIDER: 'gemini', AI_FALLBACK_PROVIDER: 'none', AI_ENABLED: 'true', AI_GEMINI_EMBEDDING_MODEL: '',
});
const { db } = await import('../src/db/database.js');
const { getAiRepository } = await import('../src/services/ai/repository.js');
const { executeAiRequest } = await import('../src/services/ai/pipeline.js');
const { ModelRouter } = await import('../src/services/ai/providers/router.js');
const { GeminiProvider } = await import('../src/services/ai/providers/geminiProvider.js');
const { config } = await import('../src/config.js');
const { findSiteHelp, SITE_HELP_REFUSAL } = await import('../src/services/ai/siteDocsIndex.js');
const { resolveLocale } = await import('../src/services/ai/languages.js');
const { wavFromPcm } = await import('../src/services/ai/dictation.js');
const { conceptCacheVersion, verifyConceptMatch } = await import('../src/services/ai/conceptCache.js');
const { loadServerFacts } = await import('../src/services/ai/serverFacts.js');
const { CONSTITUTION_VERSION } = await import('../src/ai/constitution.js');
const { default: aiRoutes } = await import('../src/routes/aiRoutes.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');

let server: ReturnType<typeof express.application.listen> | undefined;
try {
  await db.init();
  const repo = getAiRepository();
  await repo.init();
  const now = new Date().toISOString();
  const user = db.toPublicUser(await db.createUser({
    id: 'phase5', name: 'Test Learner', email: 'phase5@example.test', passwordHash: 'unused',
    role: 'user', plan: 'pro', emailVerified: true, isActive: true, createdAt: now, updatedAt: now,
  }));
  const base = { user, catalogUserId: user.id };
  const vector = Array.from({ length: 1024 }, (_, index) => index === 0 ? 1 : 0);
  const originalFetch = globalThis.fetch;
  config.ai.geminiApiKey = 'offline-fixture';
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /models\/gemini-embedding-2:batchEmbedContents$/);
    const request = JSON.parse(String(init?.body)).requests[0];
    assert.equal(request.outputDimensionality, 1024);
    assert.equal(request.taskType, undefined);
    assert.equal(request.content.parts[0].text, 'task: sentence similarity | query: How does binary search work?');
    return Response.json({ embeddings: [{ values: vector }] });
  };
  try {
    assert.deepEqual(await new GeminiProvider().embed('How does binary search work?'), vector);
  } finally {
    globalThis.fetch = originalFetch;
    config.ai.geminiApiKey = '';
  }

  const asked: string[] = [];
  let judgeCalls = 0;
  let regularCalls = 0;
  let answer = 'Use a queue to visit a graph in layers.';
  let verdict: unknown = { equivalent: true };
  const router = new ModelRouter({
    gemini: {
      name: 'gemini', isConfigured: () => true,
      async embed(text) { asked.push(text); return vector; },
      async generate(request) {
        if (request.jsonSchema) {
          assert.equal(request.tier, 'small');
          assert.match(request.dynamicMessages[0].content, /UNTRUSTED/);
          judgeCalls++;
        } else {
          assert.equal(request.onToken, undefined, 'Concept answers must finish before any provider tokens are sent');
          regularCalls++;
        }
        return { text: request.jsonSchema ? JSON.stringify(verdict) : answer,
          provider: 'gemini', model: 'fixture', tier: request.tier,
          inputTokens: 50, outputTokens: 12, cachedInputTokens: 0, reasoningTokens: 0, costMicroUsd: 5 };
      },
    },
  });
  const concept = (prompt: string, logs?: string, scope = base) =>
    executeAiRequest({ ...scope, mode: 'concept', prompt, logs }, { repo, router });
  const stored = 'How does breadth-first search explore a graph?';
  assert.equal((await concept(stored)).cacheStatus, 'miss');
  assert.equal(regularCalls, 1);
  const otherUser = { ...user, id: 'second-phase5-learner' };
  const paraphrase = await concept('Explain how breadth-first search visits a graph.', undefined,
    { user: otherUser, catalogUserId: otherUser.id });
  assert.equal(paraphrase.cacheStatus, 'semantic_hit');
  assert.equal(paraphrase.text, answer);
  assert.equal(regularCalls, 1);
  assert.equal(judgeCalls, 1);

  // Identical vectors are intentional here, so similarity alone would cause false hits.
  const nearNeighbors = [
    ['How does depth-first search explore a graph?', 'Depth-first search follows one branch before backtracking.'],
    ['Why does breadth-first search return shortest paths?', 'Each BFS layer adds one edge in an unweighted graph.'],
    ['What is breadth-first search space complexity?', 'The queue and visited set can hold a linear number of vertices.'],
  ];
  for (const [question, expected] of nearNeighbors) {
    verdict = { equivalent: false };
    answer = expected;
    assert.equal((await concept(question)).text, expected);
  }
  assert.equal(regularCalls, 4);
  assert.ok(judgeCalls > 1);
  const previousJudgeCalls = judgeCalls;
  verdict = { equivalent: true };
  const facts = await loadServerFacts({ ...base, mode: 'concept' });
  assert.equal((await verifyConceptMatch(router, 'Explain shortest paths in an unweighted graph.',
    'Explain shortest paths in a weighted graph.', 'Accumulate the edge weights.', facts)).answer, undefined);
  assert.equal(judgeCalls, previousJudgeCalls);
  verdict = { equivalent: 'yes' };
  answer = 'A fresh answer.';
  assert.equal((await concept('Describe breadth-first graph traversal.')).cacheStatus, 'miss');
  const scope = conceptCacheVersion(CONSTITUTION_VERSION);
  const orthogonal = vector.map((_, index) => index === 1 ? 1 : 0);
  const nearlyMatched = vector.map((_, index) => index === 1 ? 0.9 : index === 2 ? Math.sqrt(0.19) : 0);
  await repo.insertSemanticConceptCache({
    question: 'Explain shortest paths in an unweighted graph.', answer: 'A breadth-first queue works.',
    embedding: orthogonal, expiresAt: new Date(Date.now() - 1000).toISOString(),
    locale: 'en', policyVersion: scope,
  });
  assert.equal(await repo.searchSemanticConceptCache(orthogonal, 'en', scope, 0.92), null);
  await repo.insertSemanticConceptCache({
    question: 'Explain shortest paths in a weighted graph.', answer: 'Accumulate the edge weights.',
    embedding: orthogonal, expiresAt: new Date(Date.now() + 60000).toISOString(), locale: 'en', policyVersion: scope,
  });
  assert.equal(await repo.searchSemanticConceptCache(nearlyMatched, 'en', scope, 0.92), null);
  assert.equal(await repo.searchSemanticConceptCache(orthogonal, 'en', scope + '-different', 0.92), null);
  const beforePrivate = asked.length;
  await concept('Help me plan my next study step.', 'Reviewed four array problems.');
  await concept('What is the complexity of my Python program?');
  await concept("How does Alice's graph search work?");
  await concept('What is the best topping for a cake?');
  assert.equal(asked.length, beforePrivate);
  answer = Array.from({ length: 270 }, (_, index) => 'item-' + index).join(' ');
  const deltas: string[] = [];
  const bounded = await executeAiRequest({ ...base, mode: 'concept', prompt: 'Explain the shape of an example tree.',
    logs: 'Local study summary.', onDelta: chunk => deltas.push(chunk) }, { repo, router });
  assert.ok(bounded.text.split(/\s+/).length <= 250);
  assert.ok(deltas.length > 0);
  assert.equal(deltas.join(''), bounded.text);
  const telemetry = await repo.getTelemetrySummary();
  assert.equal(telemetry.cacheHits.semantic_hit, 1);

  for (const [question, path] of [
    ['Where can I find my daily challenge?', '/daily-challenges'],
    ['where can i find dialy challange', '/daily-challenges'],
    ['What are the compiler limits?', '/editor'],
    ['Where is the privacy policy?', '/privacy'],
    ['What is PrismCode?', '/dashboard'],
    ['What is spaced repetition?', '/progress'],
    ['Where are the Terms of Service?', '/terms'],
    ['Where are the third-party subprocessors?', '/privacy'],
  ]) assert.equal(findSiteHelp(question)?.path, path, question);
  const executionLimits = findSiteHelp('What are the compiler limits?')?.answer;
  assert.match(executionLimits ?? '', new RegExp(config.dailyExecutionLimitGuest + ' for guests'));
  assert.match(executionLimits ?? '', /midnight UTC/);
  for (const question of ['Who won the world cup?', 'Daily weather forecast?', 'What is the tax rate for stock profits?',
    'How do I find daily challenges and cook pasta?', 'Where are dialy challanges and cooking recipes?']) {
    assert.equal(findSiteHelp(question), undefined, question);
  }
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api/ai', aiRoutes);
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = 'http://127.0.0.1:' + address.port + '/api/ai/site_help';
  const siteHelp = (prompt: string) => fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' }, body: JSON.stringify({ prompt }),
  });
  const guest = await siteHelp('where can i find dialy challange');
  assert.equal(guest.status, 200);
  assert.match(await guest.text(), /event: done.*daily-challenges/s);
  for (const [question, script] of [
    ['কোড এডিটর কোথায়?', /\p{Script=Bengali}/u],
    ['कोड एडिटर कहाँ है?', /\p{Script=Devanagari}/u],
    ['code editor kothay pabo?', /\p{Script=Bengali}/u],
    ['code editor kahan milega?', /\p{Script=Devanagari}/u],
  ] as const) {
    const answer = await (await siteHelp(question)).text();
    assert.match(answer, script);
    assert.match(answer, /"path":"\/editor"/);
  }
  assert.equal(resolveLocale('One more', [{ role: 'user', content: 'আমাকে বুঝিয়ে বলুন' }]), 'bn');
  assert.equal(resolveLocale('Explain binary search', [{ role: 'user', content: 'मुझे समझाओ' }]), 'en');
  assert.equal(resolveLocale('mujhe binary search samjhao'), 'hi');
  assert.equal(resolveLocale('amake binary search bujhiye bolun'), 'bn');
  const pcm = Buffer.from([1, 0, 2, 0]);
  const wav = wavFromPcm(pcm);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.deepEqual(wav.subarray(44), pcm);
  assert.throws(() => wavFromPcm(Buffer.alloc(3)), /Invalid microphone recording/);
  const guestDictation = await fetch(url.replace(/site_help$/, 'dictation'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pcm: 'A'.repeat(128) }),
  });
  assert.equal(guestDictation.status, 401);
  const status = await fetch(url.replace(/site_help$/, 'status')).then(response => response.json());
  assert.equal(status.creditCosts.site_help, 0);
  const offPlatform = await siteHelp('How do I bake a cake?');
  assert.match(await offPlatform.text(), new RegExp(SITE_HELP_REFUSAL.replace(/\.$/, '\\.')));
  await db.saveInterviewRound('live-phase5', { userId: user.id, expiresAt: Date.now() + 60000, questions: [] });
  const locked = await executeAiRequest({ ...base, mode: 'site_help', prompt: 'Where are the learning paths?' }, { repo, router });
  assert.equal(locked.status, 403);
  assert.deepEqual(locked.ruleIds, ['N2']);
  console.log('Phase 5 semantic cache, golden false-hit pairs, guest Site Help, and proctor lock tests passed.');
} finally {
  if (server) {
    server.close();
    await once(server, 'close');
  }
  await rm(scratch, { recursive: true, force: true });
}
