import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { summarizeInterviewFeedback } from '../../src/services/ai/mockInterview/feedbackQuality.js';
import { MockInterviewStore } from '../../src/services/ai/mockInterview/store.js';

test('question and feedback-item reactions persist, validate report targets, and stay owner-scoped', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mock-interview-feedback-'));
  const filePath = path.join(directory, 'store.json');
  try {
    const store = new MockInterviewStore(filePath);
    const created = await store.createSession({
      userId: 'user-1', resumeId: null, mode: 'live', role: 'Backend Engineer', level: 'mid',
      interviewType: 'technical', lengthPreset: 'focused', jobDescription: null,
      plan: { opening_greeting: 'Welcome.', questions: [] }, currentQuestionIndex: 0, followupsUsed: 0,
      status: 'in_progress', totalInputTokens: 0, totalOutputTokens: 0, totalCostMicroUsd: 0,
    }, { role: 'interviewer', content: 'How would you make a request retry-safe?', questionIndex: 0, phase: 'technical_depth' });
    const saved = await store.saveCompletedLiveSession('user-1', created.session.id, [
      { id: 'turn-1', role: 'interviewer', content: 'How would you make a request retry-safe?', questionIndex: 0, phase: 'technical_depth' },
      { id: 'turn-2', role: 'candidate', content: 'I would use an idempotency key and a unique constraint.', questionIndex: 0, phase: 'technical_depth' },
    ], [{
      questionIndex: 0,
      questionText: 'How would you make a request retry-safe?',
      phase: 'technical_depth',
      evaluation: {
        scores: { relevance: 8, structure: 7, specificity: 8, clarity: 8 },
        strengths: ['Named an idempotency key.'],
        gaps: ['Explain recovery after a timeout.'],
        evidence_quotes: ['use an idempotency key'],
        improved_answer: 'I would use an idempotency key with a unique constraint and recover safely after timeouts.',
      },
    }], {
      overall_score: 7.8,
      hire_signal: 'hire',
      summary: 'A clear, grounded practice answer.',
      top_strengths: ['Explained a safe retry approach.'],
      top_improvements: ['Add the timeout recovery path.'],
      practice_next: 'Practice describing a duplicate request scenario.',
    }, 0, 0, 0);
    assert.ok(saved);
    const evaluationId = saved.evaluations[0].id;
    assert.ok(saved.report.itemFeedback);

    const questionId = `question:evaluation:${evaluationId}`;
    const feedbackId = `feedback:evaluation:${evaluationId}:strength:0`;
    assert.ok(await store.saveReportItemFeedback('user-1', created.session.id, questionId, { vote: 'up' }));
    assert.ok(await store.saveReportItemFeedback('user-1', created.session.id, feedbackId, { vote: 'down', unrealistic: true }));
    assert.equal(await store.saveReportItemFeedback('user-1', created.session.id, 'feedback:evaluation:unknown:strength:0', { vote: 'down' }), 'invalid_target');
    assert.equal(await store.saveReportItemFeedback('another-user', created.session.id, questionId, { vote: 'down' }), null);

    const reloaded = await new MockInterviewStore(filePath).getReport('user-1', created.session.id);
    assert.ok(reloaded);
    assert.deepEqual(reloaded.report.itemFeedback?.map(item => ({ targetId: item.targetId, vote: item.vote, unrealistic: item.unrealistic })), [
      { targetId: questionId, vote: 'up', unrealistic: false },
      { targetId: feedbackId, vote: 'down', unrealistic: true },
    ]);
    const persisted = JSON.parse(await readFile(filePath, 'utf8'));
    assert.equal(persisted.reports[0].itemFeedback[1].unrealistic, true);
    const reports = Array.from({ length: 5 }, (_, i) => ({
      ...persisted.reports[0], userId: `user-${i}`, sessionId: `session-${i}`,
    }));
    assert.deepEqual(summarizeInterviewFeedback(reports).affectedSessions, {
      suspectedUnsupportedClaims: 5,
      unrealisticQuestions: null,
      unhelpfulCoaching: 5,
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('quality triage suppresses small cohorts and counts each affected session once', () => {
  const itemFeedback = [
    { targetId: 'question:message:private-id', vote: 'down', unrealistic: true, updatedAt: '' },
    { targetId: 'question:evaluation:private-id', vote: null, unrealistic: true, updatedAt: '' },
    { targetId: 'feedback:overall:practice_next', vote: 'down', unrealistic: true, updatedAt: '' },
    { targetId: 'feedback:evaluation:private-id:strength:0', vote: null, unrealistic: false, updatedAt: '' },
  ] as const;
  const reports = Array.from({ length: 6 }, (_, i) => ({
    userId: `user-${i % 5}`, sessionId: `session-${i}`, itemFeedback: [...itemFeedback],
  }));
  const legacyReport = { userId: 'legacy', sessionId: 'legacy' };
  assert.deepEqual(summarizeInterviewFeedback([...reports.slice(0, 4), reports[0], legacyReport]), {
    minimumUsers: 5,
    affectedSessions: { suspectedUnsupportedClaims: null, unrealisticQuestions: null, unhelpfulCoaching: null },
  });
  assert.deepEqual(summarizeInterviewFeedback([...reports, legacyReport]), {
    minimumUsers: 5,
    affectedSessions: { suspectedUnsupportedClaims: null, unrealisticQuestions: 6, unhelpfulCoaching: 6 },
  });
});
