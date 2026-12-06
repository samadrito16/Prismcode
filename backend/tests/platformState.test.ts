import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { allowTestLoopbackHttp, setupLearner, tempDir } from './ai/support.js';
import type { PlatformStateRepository } from '../src/services/platformStateRepository.js';

const { JsonPlatformStateRepository, PostgresPlatformStateRepository, getPlatformStateRepository } =
  await import('../src/services/platformStateRepository.js');
const { adaptiveRouter } = await import('../src/routes/platformStateRoutes.js');
const { projectRouter } = await import('../src/routes/projectRoutes.js');
const { interactiveInterviewRouter } = await import('../src/routes/interactiveInterviewRoutes.js');
const { attachUser } = await import('../src/middleware/auth.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const { apiLimiter } = await import('../src/middleware/rateLimiter.js');
const { db, user } = await setupLearner();

const practiced = '2026-12-05T08:00:00.000Z';
const spacedItem = {
  problemId: 'two-sum', stage: 1, status: 'pending', reason: 'failed',
  triggerTimestamp: practiced, triggerDifficulty: 'Easy', nextReviewDate: '2026-12-08',
  failedSubmissionsCount: 1, consecutiveSuccessfulReviews: 0, reviewHistory: [], isGraduated: false,
};

async function verifyContract(t: TestContext, repo: PlatformStateRepository, reopen = () => repo) {
  const owner = randomUUID();
  const other = randomUUID();
  const projectId = 'kv-engine';
  const interviews: string[] = [];
  t.after(async () => {
    await Promise.all([
      repo.deleteAdaptiveState(owner), repo.deleteProjectProgress(owner, projectId),
      repo.deleteProjectProgress(other, projectId),
      ...interviews.map(id => repo.deleteInterviewSession(owner, id)),
    ]);
  });

  assert.equal(await repo.getAdaptiveState(owner), null);
  await repo.saveAdaptiveState(owner, {});
  const skillRadar = { hash_maps: { score: 42, attempts: 2, lastPracticedAt: practiced } };
  await Promise.all([
    repo.saveAdaptiveState(owner, { skillRadar, queueItems: [{ kind: 'spaced_review', problemId: 'two-sum' }] }),
    repo.saveAdaptiveState(owner, { spacedItems: [spacedItem] }),
  ]);
  const saved = await reopen().getAdaptiveState(owner);
  assert.ok(saved);
  assert.deepEqual(saved.skillRadar, skillRadar);
  assert.deepEqual(saved.spacedItems, [spacedItem]);
  assert.equal(saved.queueItems[0].problemId, 'two-sum');
  assert.equal(new Date(saved.updatedAt).toISOString(), saved.updatedAt);
  assert.equal(await repo.getAdaptiveState(other), null);
  await Promise.all([
    repo.mergeAdaptiveQueueItems(owner, [{ id: 'interview-1', score: 2 }]),
    repo.mergeAdaptiveQueueItems(owner, [{ id: 'interview-1', score: 2 }, { id: 'interview-2', score: 3 }]),
  ]);
  assert.equal((await reopen().getAdaptiveState(owner))?.queueItems.length, 3);
  assert.equal(await repo.deleteAdaptiveState(owner), true);
  assert.equal(await repo.deleteAdaptiveState(owner), false);

  const project = await repo.saveProjectProgress(owner, projectId, { filesSnapshot: { 'src/main.ts': 'export const ready = true;' } });
  assert.equal(project.unlockedMilestone, 0);
  assert.deepEqual(project.completedMilestones, []);
  await repo.saveProjectProgress(owner, projectId, {
    unlockedMilestone: 1, completedMilestones: ['parse'], reviewReports: [{ passed: true }],
  });
  await repo.saveProjectProgress(other, projectId, { filesSnapshot: { 'src/other.ts': '' } });
  const progress = await reopen().getProjectProgress(owner, projectId);
  assert.deepEqual(progress?.filesSnapshot, project.filesSnapshot);
  assert.equal(progress?.unlockedMilestone, 1);
  assert.deepEqual(progress?.reviewReports, [{ passed: true }]);
  assert.deepEqual((await repo.listProjectProgress(owner)).map(({ projectId, completedMilestones }) =>
    ({ projectId, completedMilestones })), [{ projectId, completedMilestones: ['parse'] }]);
  assert.equal(await repo.deleteProjectProgress(owner, projectId), true);
  assert.equal(await repo.getProjectProgress(owner, projectId), null);
  assert.ok(await repo.getProjectProgress(other, projectId));

  const session = await repo.createInterviewSession(owner, { kind: 'system_design', presetId: 'url-shortener' });
  interviews.push(session.id);
  assert.equal(session.status, 'active');
  assert.equal(session.canvasState, null);
  assert.equal(await repo.getInterviewSession(other, session.id), null);
  assert.equal(await repo.updateInterviewSession(other, session.id, { complete: true }), null);
  assert.equal(await repo.deleteInterviewSession(other, session.id), false);
  const transcript = [{ role: 'learner', text: 'What traffic should I plan for?', timestamp: practiced, phase: 'clarify' }] as const;
  await repo.updateInterviewSession(owner, session.id, { transcript: [...transcript], canvasState: { nodes: [{ id: 'client' }] },
    codingWork: { language: 'typescript', code: 'const value = 2;' } });
  const draft = await reopen().getInterviewSession(owner, session.id);
  assert.deepEqual(draft?.transcript, transcript);
  assert.equal(draft?.codingWork?.code, 'const value = 2;');
  assert.deepEqual(draft?.canvasState, { nodes: [{ id: 'client' }] });
  assert.equal(await repo.updateInterviewSession(owner, session.id, { previousTranscript: [], complete: true }), null);
  const attempts = await Promise.all([
    repo.updateInterviewSession(owner, session.id, { complete: true, rubricReport: { score: 80 } }),
    repo.updateInterviewSession(owner, session.id, { complete: true, rubricReport: { score: 75 } }),
  ]);
  assert.equal(attempts.filter(Boolean).length, 1);
  const completed = attempts.find(Boolean);
  assert.equal(completed?.status, 'completed');
  assert.ok(completed?.completedAt);
  assert.equal(await repo.updateInterviewSession(owner, session.id, { canvasState: null }), null);
  const list = await repo.listInterviewSessions(owner);
  assert.deepEqual(list.map(item => item.id), [session.id]);
  assert.equal('transcript' in list[0], false);
  assert.equal(await repo.deleteInterviewSession(owner, session.id), true);
  assert.equal(await repo.getInterviewSession(owner, session.id), null);
}

test('JSON repository CRUD is durable across instances, owner-scoped and serialized', async t => {
  const file = join(tempDir, 'wave-zero', 'state.json');
  await verifyContract(t, new JsonPlatformStateRepository(file), () => new JsonPlatformStateRepository(file));
});

// CI supplies its migrated disposable database. No project's DATABASE_URL is used by this test.
const pgUrl = process.env.PLATFORM_TEST_DATABASE_URL;
if (pgUrl !== undefined) {
  test('PostgreSQL migration and Prisma repository satisfy the same persistence contract', async t => {
    const url = new URL(pgUrl);
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
    assert.match(url.pathname, /_test$/);
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient({ datasourceUrl: pgUrl });
    try {
      await verifyContract(t, new PostgresPlatformStateRepository(prisma));
    } finally {
      // Contract cleanup runs in the test context before disconnecting.
      t.after(() => prisma.$disconnect());
    }
  });
}

test('platform APIs authenticate requests and protect ownership, server-owned fields, and proctoring', async t => {
  const app = express();
  app.use(cookieParser(), express.json(), attachUser);
  app.use('/api', apiLimiter);
  app.use('/api/adaptive', adaptiveRouter);
  app.use('/api/projects', projectRouter);
  app.use('/api/interviews/interactive', interactiveInterviewRouter);
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const { port } = address;
  allowTestLoopbackHttp(port);

  const other = await db.createUser({
    id: 'other-learner', name: 'Other Learner', email: 'other@example.invalid', passwordHash: 'unused',
    role: 'user', isActive: true, emailVerified: true, createdAt: practiced, updatedAt: practiced,
  });
  for (const [token, userId] of [['owner-token', user.id], ['other-token', other.id]]) {
    await db.createSession({ id: token, userId, createdAt: practiced, expiresAt: new Date(Date.now() + 60_000).toISOString() });
  }

  function request<T>(path: string, token?: string, method = 'GET', body?: unknown) {
    const data = body === undefined ? '' : JSON.stringify(body);
    return new Promise<{ status: number; body: T; cache?: string }>((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port, path: '/api' + path, method,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data),
          ...(token && { Authorization: `Bearer ${token}` }) },
      }, response => {
        let result = '';
        response.setEncoding('utf8').on('data', chunk => { result += chunk; });
        response.on('end', () => resolve({ status: response.statusCode!, body: JSON.parse(result), cache: response.headers['cache-control'] }));
        response.on('error', reject);
      });
      req.on('error', reject);
      req.end(data);
    });
  }

  for (const path of ['/adaptive/state', '/projects', '/interviews/interactive']) {
    assert.equal((await request(path)).status, 401);
  }
  const owner = 'owner-token';
  const peer = 'other-token';
  assert.equal((await request('/adaptive/state', owner, 'PUT', { skillRadar: {}, spacedItems: [] })).status, 400);
  const sync = await request<{ spacedItems: unknown[] }>('/adaptive/state', owner, 'PUT', { spacedItems: [spacedItem] });
  assert.equal(sync.cache, 'private, no-store');
  assert.deepEqual(sync.body.spacedItems, [spacedItem]);
  assert.equal((await request('/adaptive/state', peer)).body, null);
  assert.equal((await request('/projects/kv', owner, 'PUT', { filesSnapshot: { '../bad': 'x' } })).status, 400);
  assert.equal((await request('/projects/kv', owner, 'PUT', { filesSnapshot: {}, unlockedMilestone: 9 })).status, 400);
  const project = await request<{ unlockedMilestone: number }>('/projects/kv', owner, 'PUT', {
    filesSnapshot: { 'src/cache.ts': 'export const size = 1;' },
  });
  assert.equal(project.body.unlockedMilestone, 0);
  assert.deepEqual((await request('/projects', peer)).body, []);
  assert.equal((await request('/projects/kv', peer)).body, null);

  const session = await request<{ id: string; status: string }>('/interviews/interactive', owner, 'POST', {
    kind: 'system_design', presetId: 'url-shortener',
  });
  assert.equal(session.status, 201);
  assert.equal(session.body.status, 'active');
  const route = '/interviews/interactive/' + session.body.id;
  assert.equal((await request(route, peer)).status, 404);
  assert.equal((await request(route + '/canvas', peer, 'PUT', { canvasState: {} })).status, 404);
  assert.equal((await request(route + '/canvas', owner, 'PUT', { canvasState: {}, rubricReport: { score: 100 } })).status, 400);
  const layout = { nodes: [{ id: 'client', kind: 'Client', label: 'Client', x: 10, y: 10, sla: '', rps: '' }], edges: [],
    capacity: { dailyUsers: 1, readsPerUser: 1, writesPerUser: 1, payloadBytes: 1024, peakMultiplier: 5 } };
  const canvas = await request<{ canvasState: object }>(route + '/canvas', owner, 'PUT', { canvasState: layout });
  assert.deepEqual(canvas.body.canvasState, layout);
  await getPlatformStateRepository().updateInterviewSession(user.id, session.body.id, { complete: true });
  assert.equal((await request(route + '/canvas', owner, 'PUT', { canvasState: null })).status, 409);
  await db.startPlacementAttempt(user.id, 'wave-zero-proctored-fixture', 10);
  assert.equal((await request('/interviews/interactive', owner, 'POST', { kind: 'coding_interactive', presetId: 'standard' })).status, 403);
});
