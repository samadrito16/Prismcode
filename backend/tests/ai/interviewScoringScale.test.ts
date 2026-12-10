import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildEvaluateAnswerPrompt, buildFinalReportPrompt } from '../../src/services/ai/mockInterview/prompts.js';
import { MockInterviewStore } from '../../src/services/ai/mockInterview/store.js';
import { AnswerEvaluationSchema, FinalReportSchema } from '../../src/services/ai/mockInterview/schemas.js';

test('interview score schemas and prompts use a ten-point scale', () => {
  const answer = {
    scores: { relevance: 10, structure: 9, specificity: 8, clarity: 7 },
    strengths: ['Clear reasoning'],
    gaps: [],
    evidence_quotes: ['I tested the change with 20 users.'],
    improved_answer: 'I tested the change with 20 users and summarized the results.',
  };
  assert.equal(AnswerEvaluationSchema.parse(answer).scores.relevance, 10);
  assert.throws(() => AnswerEvaluationSchema.parse({ ...answer, scores: { ...answer.scores, clarity: 11 } }));

  const finalReport = {
    overall_score: 10,
    hire_signal: 'strong_hire' as const,
    summary: 'A clear and evidence-backed interview performance.',
    top_strengths: ['Clear reasoning'],
    top_improvements: ['Add more detail'],
    practice_next: 'Practice a system design scenario.',
  };
  assert.equal(FinalReportSchema.parse(finalReport).overall_score, 10);
  assert.equal(FinalReportSchema.parse({ ...finalReport, overall_score: 0 }).overall_score, 0);
  assert.throws(() => FinalReportSchema.parse({ ...finalReport, overall_score: 10.1 }));

  const answerPrompt = buildEvaluateAnswerPrompt({
    role: 'Software Engineer',
    level: 'mid',
    questionText: 'How did you improve reliability?',
    whatGoodLooksLike: 'Clear ownership and evidence',
    qaTranscript: 'I added retries and monitored the error rate.',
  });
  const reportPrompt = buildFinalReportPrompt({
    role: 'Software Engineer',
    level: 'mid',
    interviewType: 'mixed',
    evaluationsSummary: [],
  });
  assert.match(answerPrompt.system, /integer 1-10/);
  assert.match(reportPrompt.system, /0\.0-10\.0/);
});

test('legacy five-point reports are returned on a ten-point scale without modifying stored values', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'mock-interview-score-scale-'));
  const filePath = path.join(tempDir, 'store.json');
  await writeFile(filePath, JSON.stringify({
    resumes: [],
    sessions: [{ id: 'session-1', userId: 'user-1' }],
    messages: [],
    evaluations: [{
      id: 'evaluation-1',
      sessionId: 'session-1',
      questionIndex: 0,
      evaluation: {
        scores: { relevance: 4, structure: 3, specificity: 5, clarity: 2 },
      },
    }],
    reports: [{
      id: 'report-1',
      sessionId: 'session-1',
      userId: 'user-1',
      overall: { overall_score: 4.2 },
      totalCostMicroUsd: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      questionCount: 1,
      userFeedback: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    }],
    dailyUsage: {},
  }));

  try {
    const store = new MockInterviewStore(filePath);
    const firstRead = await store.getReport('user-1', 'session-1');
    const secondRead = await store.getReport('user-1', 'session-1');
    assert.ok(firstRead);
    assert.ok(secondRead);
    assert.equal(firstRead.report.scoreScale, 10);
    assert.equal(firstRead.report.overall.overall_score, 8.4);
    assert.deepEqual(firstRead.evaluations[0].evaluation.scores, {
      relevance: 8,
      structure: 6,
      specificity: 10,
      clarity: 4,
    });
    assert.equal(secondRead.report.overall.overall_score, 8.4);
    assert.equal(secondRead.evaluations[0].evaluation.scores.relevance, 8);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
