import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import cookieParser from 'cookie-parser';

const tempDir = await mkdtemp(join(tmpdir(), 'prismcode-ai-phase0-'));
process.env.DB_PATH = join(tempDir, 'db.json');
process.env.AI_STORE_PATH = join(tempDir, 'ai_store.json');
process.env.DATABASE_URL = '';
process.env.ONLINECOMPILER_API_KEY = '';

const [
  { db },
  { default: problemRoutes },
  { default: editorialRoutes },
  { catalogRouter },
  { errorHandler },
  { JsonAiRepository, currentBillingPeriodStart },
  { loadServerFacts },
  { signPlacementGrade },
  { findCatalogProblem },
  { placementRouter },
] = await Promise.all([
  import('../src/db/database.js'),
  import('../src/routes/problemRoutes.js'),
  import('../src/routes/editorialRoutes.js'),
  import('../src/routes/catalogRoutes.js'),
  import('../src/middleware/errorHandler.js'),
  import('../src/services/ai/repository.js'),
  import('../src/services/ai/serverFacts.js'),
  import('../src/services/placementVerification.js'),
  import('../src/data/questionCatalog.js'),
  import('../src/routes/placementRoutes.js'),
]);

let server: ReturnType<typeof express.application.listen> | undefined;

try {
  await db.init();
  await db.createUser({
    id: 'usr_free',
    name: 'Free Learner',
    email: 'free@example.com',
    passwordHash: 'hash',
    role: 'user',
    plan: 'free',
    emailVerified: true,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await db.createUser({
    id: 'usr_pro',
    name: 'Pro Learner',
    email: 'pro@example.com',
    passwordHash: 'hash',
    role: 'user',
    plan: 'pro',
    emailVerified: true,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  // 1. Test server-only plan gating (no x-user-plan / ?plan= spoofing)
  const app = express();
  app.use(express.json(), cookieParser());
  app.use((req, _res, next) => {
    const testUser = req.get('X-Test-User');
    if (testUser === 'free') req.user = db.toPublicUser(db.findUserById('usr_free')!);
    if (testUser === 'pro') req.user = db.toPublicUser(db.findUserById('usr_pro')!);
    next();
  });
  app.use('/problems', problemRoutes);
  app.use('/editorials', editorialRoutes);
  app.use('/catalog', catalogRouter);
  app.use('/placement', placementRouter);
  app.use(errorHandler);

  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  // Spoof attempt as anonymous and as free user must return 403
  const anonSpoofProblem = await fetch(`${base}/problems/move-zeroes/editorial?plan=premium`, {
    headers: { 'x-user-plan': 'premium' },
  });
  assert.equal(anonSpoofProblem.status, 403);

  const freeSpoofEditorial = await fetch(`${base}/editorials/move-zeroes?plan=pro`, {
    headers: { 'x-user-plan': 'pro', 'X-Test-User': 'free' },
  });
  assert.equal(freeSpoofEditorial.status, 403);

  // Unlisted sample stays 404; pro user accesses published editorial on both routes
  const missingRes = await fetch(`${base}/editorials/two-sum`);
  assert.equal(missingRes.status, 404);
  const proRes = await fetch(`${base}/problems/move-zeroes/editorial`, {
    headers: { 'X-Test-User': 'pro' },
  });
  assert.equal(proRes.status, 200);
  const proEditorialRes = await fetch(`${base}/editorials/move-zeroes`, {
    headers: { 'X-Test-User': 'pro' },
  });
  assert.equal(proEditorialRes.status, 200);

  // 2. Test JsonAiRepository atomic credits, caches, hints, concept similarity & telemetry
  const repo = new JsonAiRepository(join(tempDir, 'ai_store.json'));
  await repo.init();
  await repo.upsertPolicyVersion('1.0.0', 'abc123');

  const period = currentBillingPeriodStart();
  const concurrentReservations = await Promise.all([
    repo.reserveCreditsAtomic('usr_free', period, 10, 4),
    repo.reserveCreditsAtomic('usr_free', period, 10, 4),
    repo.reserveCreditsAtomic('usr_free', period, 10, 4),
  ]);
  const succeeded = concurrentReservations.filter((r) => r.allowed);
  const failed = concurrentReservations.filter((r) => !r.allowed);
  assert.equal(succeeded.length, 2, 'Exactly two 4-credit reservations fit inside a 10-credit limit');
  assert.equal(failed.length, 1);

  await repo.refundCredits('usr_free', period, 4);
  const quotaAfterRefund = await repo.getQuota('usr_free', period, 10);
  assert.equal(quotaAfterRefund.creditsUsed, 4);

  await repo.setExactCache('k1', { text: 'cached answer' }, '1.0.0', 60);
  const hit1 = await repo.getExactCache('k1');
  assert.equal(hit1?.hits, 1);
  await repo.setExactCache('k_expired', { text: 'old' }, '1.0.0', -5);
  assert.equal(await repo.getExactCache('k_expired'), null);

  await repo.upsertPregeneratedHint({
    problemId: 'move-zeroes',
    level: 0,
    locale: 'en',
    body: 'Move zeros while keeping relative order of non-zero numbers.',
    reviewedBy: 'usr_admin',
  });
  const hints = await repo.listPregeneratedHints('move-zeroes', 'en');
  assert.equal(hints.length, 1);

  await repo.insertSemanticConceptCache({
    question: 'What is a monotonic stack?',
    embedding: [1, 0, 0, 0],
    answer: 'A stack maintaining elements in sorted monotonic order.',
    locale: 'en',
    policyVersion: '1.0.0',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  });
  const semHit = await repo.searchSemanticConceptCache([0.99, 0.05, 0, 0], 'en', '1.0.0', 0.92);
  assert.ok(semHit && semHit.similarity! >= 0.92);
  const semMiss = await repo.searchSemanticConceptCache([0, 1, 0, 0], 'en', '1.0.0', 0.92);
  assert.equal(semMiss, null);

  await repo.recordUsage({
    userId: 'usr_free',
    feature: 'learn',
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    tier: 'mid',
    inputTokens: 500,
    cachedInputTokens: 300,
    outputTokens: 120,
    reasoningTokens: 0,
    costMicroUsd: 2500,
    cacheStatus: 'miss',
    verified: null,
    escalated: false,
    ruleIds: ['A2'],
    policyVersion: '1.0.0',
    latencyMs: 320,
  });
  const summary = await repo.getTelemetrySummary();
  assert.equal(summary.totalRequests, 1);
  assert.equal(summary.totalCostMicroUsd, 2500);

  const flags = await repo.setRuntimeFlags({ disabledModes: { repo_fix: true } }, 'usr_admin');
  assert.equal(flags.disabledModes.repo_fix, true);

  // 3. Test ServerFacts proctored locks & server-side Hint Ladder
  // 3a. Contest lock active before endTime, unlocked after endTime
  const contest = db.getContests()[0];
  const contestProblemId = contest.problems[0].problemId;
  const duringContest = await loadServerFacts({
    user: db.toPublicUser(db.findUserById('usr_pro')!),
    catalogUserId: 'usr_pro',
    mode: 'learn',
    problemId: contestProblemId,
    contestId: contest.id,
    nowMs: Date.parse(contest.startTime) + 60_000,
  });
  assert.equal(duringContest.integrityLock, true);
  assert.equal(duringContest.allowedHintLevel, 0);

  const afterContest = await loadServerFacts({
    user: db.toPublicUser(db.findUserById('usr_pro')!),
    catalogUserId: 'usr_pro',
    mode: 'learn',
    problemId: contestProblemId,
    contestId: contest.id,
    nowMs: Date.parse(contest.endTime) + 60_000,
  });
  assert.equal(afterContest.integrityLock, false);

  // 3b. Interview round lock while active, unlocked for debrief ONLY after completion
  const roundRes = await fetch(`${base}/catalog/interview/rounds`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset: 'faang_standard' }),
  });
  assert.equal(roundRes.status, 201);
  const setCookie = roundRes.headers.get('set-cookie') || '';
  const guestMatch = setCookie.match(/prismcode_catalog_guest=([a-f0-9]{48})/);
  assert.ok(guestMatch, 'Interview round should issue catalog guest cookie');
  const guestCatalogId = `guest:${guestMatch[1]}`;
  const roundPayload = (await roundRes.json()) as { id: string; problems: Array<{ id: string }> };
  const interviewProbId = roundPayload.problems[0].id;

  const liveInterviewDebriefAttempt = await loadServerFacts({
    catalogUserId: guestCatalogId,
    mode: 'debrief',
    problemId: interviewProbId,
    roundId: roundPayload.id,
  });
  assert.equal(liveInterviewDebriefAttempt.integrityLock, true, 'Debrief must stay locked while round is live');

  const completeRes = await fetch(`${base}/catalog/interview/rounds/${roundPayload.id}/complete`, {
    method: 'POST',
    headers: { Cookie: `prismcode_catalog_guest=${guestMatch[1]}` },
  });
  assert.equal(completeRes.status, 204);

  const postInterviewDebrief = await loadServerFacts({
    catalogUserId: guestCatalogId,
    mode: 'debrief',
    problemId: interviewProbId,
    roundId: roundPayload.id,
  });
  assert.equal(postInterviewDebrief.integrityLock, false);

  const wrongUserDebrief = await loadServerFacts({
    catalogUserId: 'guest:otheruser',
    mode: 'debrief',
    problemId: interviewProbId,
    roundId: roundPayload.id,
  });
  assert.equal(wrongUserDebrief.integrityLock, true);

  // 3c. Placement lock while live vs signed post-submission receipt debrief
  const placementProb = findCatalogProblem('move-zeroes');
  assert.ok(placementProb);
  // Find any placement problem dynamically from DB catalog
  const placementRes = await fetch(`${base}/problems`);
  assert.equal(placementRes.status, 200);
  const placementRound = await loadServerFacts({
    catalogUserId: 'usr_pro',
    mode: 'learn',
    assessmentId: 'tcs-nqt-prime-2026',
  });
  assert.equal(placementRound.integrityLock, true);

  // 3d. Server-side Hint Ladder progression (L1 -> L2 after 5 min -> L3 after 2 fails -> L4 assisted/solved)
  const freeUser = db.toPublicUser(db.findUserById('usr_free')!);
  const t0 = Date.now();
  const l1Facts = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'learn',
    problemId: 'move-zeroes',
    requestedHintLevel: 4,
    nowMs: t0,
  });
  assert.equal(l1Facts.allowedHintLevel, 1);
  assert.equal(l1Facts.effectiveHintLevel, 1, 'Server must clamp requested L4 down to L1');

  const l2Facts = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'learn',
    problemId: 'move-zeroes',
    requestedHintLevel: 2,
    nowMs: t0 + 6 * 60_000,
  });
  assert.equal(l2Facts.allowedHintLevel, 2);
  assert.equal(l2Facts.effectiveHintLevel, 2);

  await db.createSubmission({
    id: 'sub_1',
    userId: freeUser.id,
    problemId: 'move-zeroes',
    title: 'Move Zeroes',
    difficulty: 'Easy',
    topics: ['Array'],
    outcome: 'wrong_answer',
    language: 'python',
    timestamp: new Date(t0).toISOString(),
  });
  await db.createSubmission({
    id: 'sub_2',
    userId: freeUser.id,
    problemId: 'move-zeroes',
    title: 'Move Zeroes',
    difficulty: 'Easy',
    topics: ['Array'],
    outcome: 'runtime_error',
    language: 'python',
    timestamp: new Date(t0).toISOString(),
  });

  const l3Facts = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'learn',
    problemId: 'move-zeroes',
    requestedHintLevel: 3,
    nowMs: t0 + 6 * 60_000,
  });
  assert.equal(l3Facts.allowedHintLevel, 3);
  assert.equal(l3Facts.effectiveHintLevel, 3);

  const l4AssistedFacts = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'learn',
    problemId: 'move-zeroes',
    requestedHintLevel: 4,
    confirmAssistedReveal: true,
    nowMs: t0 + 6 * 60_000,
  });
  assert.equal(l4AssistedFacts.allowedHintLevel, 4);
  assert.equal(l4AssistedFacts.isAssisted, true);

  // Placement receipt debrief check
  const { getPool } = await import('../src/data/questionCatalog.js');
  const placementProbEntry = getPool('placement')[0];
  const validReceipt = signPlacementGrade({
    userId: freeUser.id,
    problemId: placementProbEntry.id,
    version: placementProbEntry.version,
    passedCases: 3,
    totalCases: 5,
    verdict: 'Wrong Answer',
    timestamp: t0,
  });
  const livePlacementProblem = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'learn',
    problemId: placementProbEntry.id,
  });
  assert.equal(livePlacementProblem.integrityLock, true);

  const placementDebrief = await loadServerFacts({
    user: freeUser,
    catalogUserId: freeUser.id,
    mode: 'debrief',
    problemId: placementProbEntry.id,
    gradeReceipt: validReceipt,
  });
  assert.equal(placementDebrief.integrityLock, true, 'One coding grade must not unlock an assessment debrief');
  const catalog = await fetch(base + '/placement').then(response => response.json()) as Array<{ id: string }>;
  const assessmentId = catalog[0].id;
  const testHeaders = { 'X-Test-User': 'free', 'Content-Type': 'application/json' };
  const start = () => fetch(`${base}/placement/${assessmentId}/start`, { method: 'POST', headers: testHeaders });
  const started = await start();
  assert.equal(started.status, 201);
  const attempt = await started.json() as { id: string; startedAt: number };
  const scope = { user: freeUser, catalogUserId: freeUser.id, mode: 'debrief' as const, assessmentId };
  assert.equal((await loadServerFacts(scope)).integrityLock, true);
  const grade = (attemptId?: string) => fetch(`${base}/placement/${assessmentId}/grade`, {
    method: 'POST', headers: testHeaders,
    body: JSON.stringify({ answers: {}, receipts: {}, startedAt: attempt.startedAt, attemptId, tabSwitchCount: 0 }),
  });
  assert.equal((await grade()).status, 409);
  const graded = await grade(attempt.id);
  assert.equal(graded.status, 200);
  const { completionReceipt } = await graded.json() as { completionReceipt: string };
  assert.ok(completionReceipt);
  assert.equal((await loadServerFacts({ ...scope, completionReceipt })).integrityLock, false);
  assert.equal((await loadServerFacts({ ...scope, completionReceipt, catalogUserId: 'different-user' })).integrityLock, true);
  assert.equal((await loadServerFacts({ ...scope, completionReceipt, assessmentId: 'different-assessment' })).integrityLock, true);
  assert.equal((await loadServerFacts({ ...scope, completionReceipt, mode: 'placement_practice' })).integrityLock, true);
  assert.equal((await start()).status, 201);
  assert.equal((await loadServerFacts({ ...scope, completionReceipt })).integrityLock, true, 'Retake invalidates the old debrief');
  assert.equal((await grade(attempt.id)).status, 409);

  console.log('Phase 0 AI security, persistence, and proctoring lock tests passed.');
} finally {
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await rm(tempDir, { recursive: true, force: true });
}
