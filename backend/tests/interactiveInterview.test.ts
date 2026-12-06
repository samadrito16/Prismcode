import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { LiveServerMessage } from '@google/genai';
import WebSocket from 'ws';
import type { GoogleGenAI } from '@google/genai';
import http from 'node:http';
import { test } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import { allowTestLoopbackHttp, setupLearner } from './ai/support.js';
import type { GenerateParams } from '../src/services/ai/providers/types.js';

process.env.GEMINI_API_KEY = 'synthetic-interview-voice-key';
process.env.AI_LIVE_ENABLED = 'true';
const { db, user } = await setupLearner();
const { interactiveInterviewRouter } = await import('../src/routes/interactiveInterviewRoutes.js');
const { attachUser } = await import('../src/middleware/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const { defaultModelRouter } = await import('../src/services/ai/providers/router.js');
const { getAiRepository, currentBillingPeriodStart } = await import('../src/services/ai/repository.js');
const { getPlatformStateRepository } = await import('../src/services/platformStateRepository.js');
const { loadServerFacts } = await import('../src/services/ai/serverFacts.js');
const { runOutputGate } = await import('../src/services/ai/gates.js');
const { commitVoiceInterviewTurn } = await import('../src/services/interactiveInterview.js');
const { CONSTITUTION_VERSION, MODE_CREDIT_COSTS } = await import('../src/ai/constitution.js');
const { createLiveTicket } = await import('../src/services/ai/liveAccess.js');
const { attachLiveAiWebSocketServer } = await import('../src/services/ai/liveRelay.js');
const { calculateCapacity, rubricDimensions } = await import('../src/shared/interview/types.js');
const ai = getAiRepository();
await ai.init();

const prompt = 'You’ve identified the main request flow. What assumption would you validate before choosing storage?';
const rubric = Object.fromEntries(rubricDimensions.map(({ id }, index) => [id, {
  score: index < 2 ? 4 : 2, evidence: 'The learner described how requests enter the service.',
  improvement: 'Explain the expected load and one failure scenario.',
}]));

test('interview gate rejects bare code, diagrams, hidden tests, and extra questions', () => {
  const facts = { mode: 'interview_turn' as const, effectiveHintLevel: 0 as const };
  assert.equal(CONSTITUTION_VERSION, '1.1.0');
  assert.equal(MODE_CREDIT_COSTS.interview_turn, 2);
  assert.equal(MODE_CREDIT_COSTS.system_design_review, 4);
  assert(runOutputGate(prompt, facts).ok);
  for (const output of [
    'Here is the answer. function solve(x) { return x; } What do you think?',
    'Use Client --> API --> DB. Does that fit?',
    'The hidden tests use empty arrays. How would you handle that?',
    'That sounds good. Why? What else?',
    'Here is the solution. What alternatives are there?',
    'Store each value as a key. Look up its complement. What is the memory cost?',
  ]) assert.equal(runOutputGate(output, facts).ok, false, output);
  assert(runOutputGate(JSON.stringify(rubric), { ...facts, interviewGrade: true }).ok);
  assert.equal(runOutputGate(JSON.stringify({ ...rubric, precision: { score: 8, evidence: 'Claim', improvement: 'Practice' } }),
    { ...facts, interviewGrade: true }).ok, false);
  const estimate = calculateCapacity({ dailyUsers: 86_400, readsPerUser: 4, writesPerUser: 1, payloadBytes: 100, peakMultiplier: 2 });
  assert.equal(estimate.peakReadQps, 8);
  assert.equal(estimate.storageBytesPerYear, 86_400 * 365 * 100);
});

test('owned interview text streams and completes with a private rubric and idempotent study gaps', { timeout: 18_000 }, async t => {
  const generated: GenerateParams[] = [];
  let invalidGrade = false;
  t.mock.method(defaultModelRouter, 'hasAnyConfiguredProvider', () => true);
  t.mock.method(defaultModelRouter, 'generateWithFailover', async (request: GenerateParams) => {
    generated.push(request);
    return { text: request.jsonSchema ? invalidGrade ? '{"precision": {"score": 99}}' : JSON.stringify(rubric) : prompt,
      provider: 'gemini', tier: request.tier, model: 'fixture', inputTokens: 1, cachedInputTokens: 0,
      outputTokens: 5, reasoningTokens: 0, costMicroUsd: 1 };
  });
  const other = await db.createUser({ id: 'other-interview-user', email: 'other-interview@example.invalid', name: 'Other learner',
    passwordHash: 'unused', role: 'user', isActive: true, emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const tokens = { owner: 'interview-owner-test-token', other: 'interview-other-test-token' };
  for (const [id, userId] of [[tokens.owner, user.id], [tokens.other, other.id]]) {
    await db.createSession({ id, userId, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 180_000).toISOString() });
  }
  const app = express();
  app.use(cookieParser(), express.json(), attachUser);
  app.use('/interviews/interactive', interactiveInterviewRouter);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  const { port } = address;
  allowTestLoopbackHttp(port);

  function request(path: string, method = 'GET', body?: object, token: string | null = tokens.owner, accept = 'application/json') {
    const payload = body ? JSON.stringify(body) : '';
    return new Promise<{ status: number; body: any; raw: string }>((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, method, path: '/interviews/interactive' + path,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), Accept: accept,
          ...(token && { Authorization: 'Bearer ' + token }) } }, res => {
        let raw = '';
        res.setEncoding('utf8').on('data', chunk => { raw += chunk; });
        res.on('end', () => resolve({ status: res.statusCode!, raw,
          body: res.headers['content-type']?.includes('json') ? JSON.parse(raw) : null }));
      });
      req.on('error', reject);
      req.end(payload);
    });
  }

  async function getOwnedSnapshot(id: string) {
    const row = await getPlatformStateRepository().getInterviewSession(user.id, id);
    assert(row);
    return row;
  }

  assert.equal((await request('/options', 'GET', undefined, null)).status, 401);
  const options = await request('/options');
  assert.equal(options.body.design.length, 8);
  assert(options.body.design.every((item: any) => item.targets.length && item.checkpoints.length === 4));
  assert.equal((await request('', 'POST', { kind: 'coding_interactive', presetId: 'interactive-coding', problemId: 'gain-chain-subarray-budget' })).status, 404);
  const creation = await request('', 'POST', { kind: 'system_design', presetId: 'url-shortener' });
  assert.equal(creation.status, 201, creation.raw);
  const id = creation.body.id;
  const ownerFacts = { user, catalogUserId: user.id, mode: 'interview_turn' as const, interviewSessionId: id };
  assert.equal((await request('/' + id + '/detail', 'GET', undefined, tokens.other)).status, 404);
  assert.equal((await request('/' + id + '/turn', 'POST', { text: 'I have a plan.' }, tokens.other)).status, 404);
  assert.equal((await loadServerFacts({ ...ownerFacts, user: undefined })).integrityLock, true);
  assert.equal((await loadServerFacts({ ...ownerFacts, problemId: 'move-zeroes' })).integrityLock, true);
  assert.equal((await loadServerFacts({ ...ownerFacts, roundId: 'proctored-round-fixture' })).integrityLock, true);
  assert.equal((await loadServerFacts({ ...ownerFacts, requestedHintLevel: 4 })).effectiveHintLevel, 0);

  const canvasState = { nodes: [{ id: 'client', kind: 'Client', label: 'Client', x: 5, y: 7, sla: '', rps: '50K' }], edges: [],
    capacity: { dailyUsers: 1000, readsPerUser: 2, writesPerUser: 1, payloadBytes: 120, peakMultiplier: 5 } };
  assert.equal((await request('/' + id + '/work', 'PUT', { canvasState })).status, 200);
  assert.equal((await request('/' + id + '/complete', 'POST', {})).status, 422);
  const turn = await request('/' + id + '/turn', 'POST', { text: 'I would clarify latency goals for redirect requests.', canvasState },
    tokens.owner, 'text/event-stream');
  assert.equal(turn.status, 200, turn.raw);
  assert.match(turn.raw, /event: delta/);
  assert.match(turn.raw, /event: done/);
  assert.equal(generated[0].onToken, undefined);
  assert.match(generated[0].problemStaticContext!, /50,000 peak redirects/);
  const detail = (await request('/' + id + '/detail')).body;
  assert.equal(detail.session.transcript.length, 2);
  assert.deepEqual(detail.session.canvasState, canvasState);
  assert.deepEqual((await getOwnedSnapshot(id)).transcript[0].work?.canvasState, canvasState);
  const voice = await commitVoiceInterviewTurn(user, id, (await getPlatformStateRepository().getInterviewSession(user.id, id))!,
    'I would measure redirect latency.', 'The hidden tests check the following. Should I list them?');
  assert.equal(voice?.gated, false);
  assert.equal(voice?.session.transcript.length, 4);
  assert(!voice?.reply.includes('hidden tests'));
  const phase2 = (await request('/' + id + '/detail')).body;
  assert.equal(phase2.phase, 'approach');

  invalidGrade = true;
  const invalid = await request('/' + id + '/complete', 'POST', { canvasState });
  assert.equal(invalid.status, 502, invalid.raw);
  assert.equal((await request('/' + id + '/detail')).body.session.status, 'active');
  assert.equal((await ai.getQuota(user.id, currentBillingPeriodStart(), 1200)).creditsUsed, 2);
  invalidGrade = false;
  const scorecard = await request('/' + id + '/complete', 'POST', { canvasState });
  assert.equal(scorecard.status, 200, scorecard.raw);
  assert.deepEqual(scorecard.body.session.rubricReport, rubric);
  assert.equal(scorecard.body.session.status, 'completed');
  assert.equal((await ai.getQuota(user.id, currentBillingPeriodStart(), 1200)).creditsUsed, 6);
  assert.equal((await request('/' + id + '/complete', 'POST', {})).status, 200);
  const study = await getPlatformStateRepository().getAdaptiveState(user.id);
  assert.equal(study?.queueItems.filter(item => item.sourceSessionId === id).length, 3);
  assert.equal((await loadServerFacts(ownerFacts)).integrityLock, true);
  assert.equal((await request('/' + id + '/turn', 'POST', { text: 'One more question.' })).status, 409);

  const coding = await request('', 'POST', { kind: 'coding_interactive', presetId: 'interactive-coding', problemId: 'move-zeroes' });
  assert.equal(coding.status, 201, coding.raw);
  const code = { codingWork: { language: 'typescript', code: 'const count: number = 2;' } };
  assert.equal((await request('/' + coding.body.id + '/work', 'PUT', code)).status, 200);
  const codingReport = (await request('/' + coding.body.id + '/detail')).body;
  assert.equal(codingReport.session.codingWork.code, code.codingWork.code);
  assert(!('references' in codingReport.coding) && !('testCases' in codingReport.coding));
  await db.saveInterviewRound('wave2a-proctored-interview-fixture', { userId: user.id, questions: [], expiresAt: Date.now() + 60_000 });
  assert.equal((await loadServerFacts({ ...ownerFacts, interviewSessionId: coding.body.id })).integrityLock, true);
  assert.equal((await request('/' + coding.body.id + '/turn', 'POST', { text: 'I have a plan.' })).status, 403);
  assert.equal((await request('/' + coding.body.id + '/complete', 'POST', code)).status, 403);
});

test('scoped Live relay stores voice exchanges and buffers audio until the complete turn passes N13', { timeout: 12_000 }, async t => {
  const voiceUser = await db.createUser({ id: 'voice-interview-test', email: 'voice-interview@example.invalid', name: 'Voice learner',
    passwordHash: 'unused', role: 'user', isActive: true, emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const profile = db.toPublicUser(voiceUser);
  const store = getPlatformStateRepository();
  const session = await store.createInterviewSession(profile.id, { kind: 'system_design', presetId: 'url-shortener' });
  const server = http.createServer();
  let callback: Parameters<GoogleGenAI['live']['connect']>[0]['callbacks'] | undefined;
  const phaseUpdates: unknown[] = [];
  const origin = 'http://localhost:5174';
  attachLiveAiWebSocketServer(server, value => value === origin, async params => {
    callback = params.callbacks;
    assert.match(String(params.config?.systemInstruction), /interview phase|Server-selected phase/i);
    assert(!params.config?.tools?.length);
    queueMicrotask(() => callback?.onmessage(Object.assign(new LiveServerMessage(), { setupComplete: {} })));
    return { sendRealtimeInput() {}, sendClientContent(content) { phaseUpdates.push(content); }, close() {} };
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  allowTestLoopbackHttp(address.port);
  await assert.rejects(createLiveTicket(user, { interviewSessionId: session.id }), { statusCode: 403 });
  const ticket = await createLiveTicket(profile, { interviewSessionId: session.id });
  const socket = new WebSocket('ws://127.0.0.1:' + address.port + '/api/ai/live',
    ['prismcode-live', 'ticket.' + ticket.token], { origin });
  const events: { type: string; text?: string; data?: string }[] = [];
  socket.on('message', payload => events.push(JSON.parse(payload.toString())));
  t.after(async () => {
    socket.terminate();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  async function until(check: () => boolean) {
    for (let i = 0; i < 100 && !check(); i++) await delay(15);
    assert(check());
  }
  const emit = (content: NonNullable<LiveServerMessage['serverContent']>) =>
    callback?.onmessage(Object.assign(new LiveServerMessage(), { serverContent: content }));
  await until(() => events.some(event => event.type === 'ready'));
  emit({ inputTranscription: { text: 'I would clarify the load.' },
    outputTranscription: { text: 'Here is the solution. Use a full flowchart', finished: false },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm', data: 'AAAA' } }] } });
  await delay(30);
  assert(!events.some(event => event.type === 'audio'));
  emit({ outputTranscription: { text: '. Would you like it?', finished: true }, turnComplete: true });
  await until(() => events.filter(event => event.type === 'turn_complete').length === 1);
  assert(!events.some(event => event.type === 'audio' || event.text?.includes('full flowchart')));
  emit({ inputTranscription: { text: 'I would define the redirect latency.' },
    outputTranscription: { text: prompt, finished: true },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm', data: 'BBBB' } }] }, turnComplete: true });
  await until(() => events.filter(event => event.type === 'turn_complete').length === 2);
  assert.deepEqual(events.filter(event => event.type === 'audio').map(event => event.data), ['BBBB']);
  assert.match(JSON.stringify(phaseUpdates), /next turn: approach/);
  const usageBeforeClose = (await ai.getTelemetrySummary()).totalRequests;
  socket.close();
  await once(socket, 'close');
  for (let i = 0; i < 60 && (await ai.getTelemetrySummary()).totalRequests === usageBeforeClose; i++) await delay(20);
  assert((await ai.getTelemetrySummary()).totalRequests > usageBeforeClose);
  const saved = await store.getInterviewSession(profile.id, session.id);
  assert.equal(saved?.transcript.length, 4);
  assert.equal(saved?.transcript.at(-1)?.text, prompt);
});
