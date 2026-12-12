import './support.js';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { JsonAiRepository } from '../../src/services/ai/repository.js';
import { MockInterviewStore } from '../../src/services/ai/mockInterview/store.js';
import { Database } from '../../src/db/database.js';

for (const [name, create] of [
  ['AI', (file: string) => new JsonAiRepository(file)],
  ['interview', (file: string) => new MockInterviewStore(file)],
] as const) {
  test(`${name} storage preserves unreadable data and requires a fresh instance after restore`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'codewise-launch-'));
    try {
      const file = join(root, 'store.json');
      for (const corrupt of ['{"broken":', '[]']) {
        await writeFile(file, corrupt);
        const store = create(file);
        await assert.rejects(store.init(), /storage is temporarily unavailable/i);
        assert.equal(await readFile(file, 'utf8'), corrupt);
        await writeFile(file, '{}');
        await assert.rejects(store.init(), /storage is temporarily unavailable/i);
        await create(file).init();
      }
      const directory = join(root, 'not-a-store');
      await mkdir(directory);
      await assert.rejects(create(directory).init(), /storage is temporarily unavailable/i);
      await create(join(root, 'new', 'store.json')).init();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

test('restored JSON files retain a synthetic learner, saved progress, an interview report and AI credits', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codewise-restore-'));
  try {
    const files = ['accounts.json', 'ai.json', 'interview.json'];
    const [accounts, ai, interview] = files.map(file => join(root, file));
    const db = new Database(accounts);
    const ledger = new JsonAiRepository(ai);
    const interviews = new MockInterviewStore(interview);
    const learner = 'restore-learner';
    const now = new Date().toISOString();
    const period = now.slice(0, 10);
    await db.init();
    await db.createUser({
      id: learner, name: 'Restore Learner', email: 'restore@example.invalid', passwordHash: 'synthetic',
      role: 'user', emailVerified: true, isActive: true, createdAt: now, updatedAt: now,
    });
    await db.recordProblemSolved(learner, 'two-sum');
    await ledger.reserveCreditsAtomic(learner, period, 10, 2);
    const { session } = await interviews.createSession({
      userId: learner, mode: 'live', resumeId: null, role: 'Backend Engineer', level: 'mid',
      interviewType: 'technical', lengthPreset: 'focused', jobDescription: null,
      plan: { opening_greeting: 'Welcome.', questions: [] }, currentQuestionIndex: 0, followupsUsed: 0,
      status: 'in_progress', totalInputTokens: 0, totalOutputTokens: 0, totalCostMicroUsd: 0,
    }, { role: 'interviewer', content: 'How would you test this change?', questionIndex: 0, phase: 'technical_depth' });
    assert.ok(await interviews.saveCompletedLiveSession(learner, session.id, [
      { id: 'question', role: 'interviewer', content: 'How would you test this change?', questionIndex: 0, phase: 'technical_depth' },
      { id: 'answer', role: 'candidate', content: 'I would start with empty input.', questionIndex: 0, phase: 'technical_depth' },
    ], [], {
      overall_score: null, hire_signal: null, summary: 'Practice report', top_strengths: [],
      top_improvements: [], practice_next: 'Try another practice session.',
    }, 0, 0, 0));
    const originalInterview = await interviews.getReport(learner, session.id);
    assert.ok(originalInterview);

    const restore = join(root, 'restored');
    await mkdir(restore);
    await Promise.all(files.map(file => copyFile(join(root, file), join(restore, file))));
    const restoredDb = new Database(join(restore, files[0]));
    await restoredDb.init();
    assert.equal(restoredDb.findUserById(learner)?.name, 'Restore Learner');
    assert.deepEqual(restoredDb.getUserProgress(learner).solvedIds, ['two-sum']);
    assert.equal((await new JsonAiRepository(join(restore, files[1])).getQuota(learner, period, 10)).creditsUsed, 2);
    const restoredInterview = await new MockInterviewStore(join(restore, files[2])).getReport(learner, session.id);
    assert.equal(restoredInterview?.report.id, originalInterview.report.id);
    assert.deepEqual(restoredInterview?.report.overall, originalInterview.report.overall);
    assert.deepEqual(restoredInterview?.messages.map(({ role, content }) => ({ role, content })),
      originalInterview.messages.map(({ role, content }) => ({ role, content })));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
