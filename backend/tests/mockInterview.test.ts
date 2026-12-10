import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createMockInterviewRouter } from '../src/routes/mockInterviewRoutes.js';
import { ModelRouter } from '../src/services/ai/providers/router.js';
import type { AiProvider, GenerateParams, GenerateResult } from '../src/services/ai/providers/types.js';
import { JsonAiRepository } from '../src/services/ai/repository.js';
import { parseResumeWithGemini } from '../src/services/ai/mockInterview/parseResume.js';
import { planInterviewWithGemini } from '../src/services/ai/mockInterview/planInterview.js';
import { runNextTurnWithGemini } from '../src/services/ai/mockInterview/nextTurn.js';
import { sanitizeParsedResume } from '../src/services/ai/mockInterview/sanitizeResume.js';
import { MockInterviewStore } from '../src/services/ai/mockInterview/store.js';

function makeMockProvider(handler: (params: GenerateParams, callIdx: number) => string): AiProvider {
  let calls = 0;
  return {
    name: 'gemini',
    isConfigured: () => true,
    async generate(params: GenerateParams): Promise<GenerateResult> {
      calls += 1;
      const text = handler(params, calls);
      return {
        text,
        provider: 'gemini',
        model: params.tier === 'frontier' ? 'gemini-3.8-flash' : 'gemini-3.5-flash-lite',
        tier: params.tier,
        inputTokens: 120,
        cachedInputTokens: 0,
        outputTokens: 80,
        reasoningTokens: 0,
        costMicroUsd: 250,
      };
    },
  };
}

test('parseResumeWithGemini retries once on invalid JSON and succeeds', async () => {
  const router = new ModelRouter({
    gemini: makeMockProvider((_, callIdx) => {
      if (callIdx === 1) return 'not valid json at all';
      return JSON.stringify({
        name: 'Adrita Biswas',
        contact: { email: 'a@example.com', phone: '', links: [] },
        summary: 'Backend engineer',
        education: [],
        experience: [{ company: 'Acme', title: 'SWE', dates: '2024', bullets: ['Built APIs'] }],
        projects: [{ name: 'PrismCode', tech: ['TypeScript'], bullets: ['Reduced latency 30%'] }],
        skills: ['TypeScript', 'Node.js'],
        certifications: [],
      });
    }),
  });

  const { parsed, metrics } = await parseResumeWithGemini('Adrita Biswas SWE at Acme...', router);
  assert.equal(parsed.name, 'Adrita Biswas');
  assert.equal(parsed.projects[0]?.name, 'PrismCode');
  assert.equal(metrics.inputTokens, 240);
  assert.equal(metrics.costMicroUsd, 500);
});

test('parseResumeWithGemini normalizes string tech/skills, strips contact & social PII, and preserves metrics', async () => {
  const router = new ModelRouter({
    gemini: makeMockProvider(() =>
      JSON.stringify({
        name: 'Adrita',
        contact: { email: 'adrita@example.com', phone: '+91 98765 43210', links: 'https://github.com/a, https://linkedin.com/in/a' },
        summary: 'Backend engineer | adrita@example.com | +91 98765 43210 | linkedin.com/in/a | @adritadev',
        education: [{ institution: 'IIT', degree: 'B.Tech', years: '2020-2024', grade: null }],
        experience: [
          {
            company: 'Acme',
            title: 'SWE',
            dates: 'Jul 2023 - Present',
            bullets: ['Scaled API to 45,000+ users with 99.95% uptime; contact a@acme.com or github.com/acme/repo'],
          },
        ],
        projects: [{ name: 'App', tech: 'React, TypeScript, PostgreSQL, GitHub Actions, C++', bullets: '- Built UI\n- Built API' }],
        skills: 'Node.js, Gemini API, GitHub Actions, x.com/adrita',
        certifications: null,
      }),
    ),
  });

  const { parsed } = await parseResumeWithGemini('Adrita IIT...', router);
  assert.equal('contact' in parsed, false);
  assert.equal(parsed.summary, 'Backend engineer');
  assert.equal(parsed.education[0]?.years, '2020-2024');
  assert.deepEqual(parsed.experience[0]?.bullets, ['Scaled API to 45,000+ users with 99.95% uptime; contact or']);
  assert.deepEqual(parsed.projects[0]?.tech, ['React', 'TypeScript', 'PostgreSQL', 'GitHub Actions', 'C++']);
  assert.deepEqual(parsed.projects[0]?.bullets, ['Built UI', 'Built API']);
  assert.deepEqual(parsed.skills, ['Node.js', 'Gemini API', 'GitHub Actions']);
  assert.equal(JSON.stringify(parsed).includes('adrita@example.com'), false);
  assert.equal(JSON.stringify(parsed).includes('98765'), false);
  assert.equal(JSON.stringify(parsed).includes('linkedin.com'), false);
  assert.equal(JSON.stringify(parsed).includes('github.com'), false);
  assert.equal(JSON.stringify(parsed).includes('x.com'), false);
});

test('MockInterviewStore strips legacy contact and PII when loading existing resumes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prismcode-mi-legacy-'));
  const storePath = path.join(tmpDir, 'mock_interviews.json');
  fs.writeFileSync(
    storePath,
    JSON.stringify({
      resumes: [
        {
          id: 'legacy-1',
          userId: 'user-1',
          fileName: 'legacy.pdf',
          fileSize: 100,
          rawText: 'raw',
          parsed: {
            name: 'Aarav Mehta',
            contact: { email: '[REDACTED_EMAIL]', phone: '+91 98765 43210', links: ['github.com/aarav'] },
            summary: 'Engineer | Phone: +91 98765 43210 | [REDACTED_EMAIL]',
            education: [],
            experience: [],
            projects: [],
            skills: ['TypeScript'],
            certifications: [],
          },
          analysis: null,
          jobDescription: null,
          costMicroUsd: 0,
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      ],
    }),
  );

  try {
    const store = new MockInterviewStore(storePath);
    const resumes = await store.listResumes('user-1');
    assert.equal(resumes.length, 1);
    assert.equal('contact' in resumes[0].parsed, false);
    assert.equal(resumes[0].parsed.summary, 'Engineer');
    const clean = sanitizeParsedResume(resumes[0].parsed);
    assert.deepEqual(clean, resumes[0].parsed);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('planInterviewWithGemini supports full_loop (22 questions) and nextTurn enforces follow-up cap in code', async () => {
  const fullQuestions = Array.from({ length: 22 }, (_, i) => ({
    id: i + 1,
    text: `Question ${i + 1}: Tell me about system component ${i + 1}.`,
    phase: i === 0 ? 'warmup' : i < 7 ? 'resume_deep_dive' : i < 15 ? 'technical_depth' : i < 20 ? 'behavioral_ownership' : 'candidate_qa',
    category: i < 7 ? 'resume_based' : 'role_based',
    what_good_looks_like: 'Concrete architecture and metrics',
    max_followups: 2,
  }));

  const router = new ModelRouter({
    gemini: makeMockProvider((params) => {
      if (params.systemStaticPrefix.includes('designing a realistic')) {
        return JSON.stringify({ opening_greeting: 'Welcome to your full interview loop.', questions: fullQuestions });
      }
      // Force model to always try follow_up, even when followupsUsed >= max_followups
      return JSON.stringify({ action: 'follow_up', message: 'Can you elaborate?', reason: 'probe' });
    }),
  });

  const { plan } = await planInterviewWithGemini(
    { role: 'Backend Engineer', level: 'senior', interviewType: 'mixed', lengthPreset: 'full_loop' },
    router,
  );
  assert.equal(plan.questions.length, 22);

  const turn = await runNextTurnWithGemini(
    {
      role: 'Backend Engineer',
      level: 'senior',
      interviewType: 'mixed',
      plan,
      currentQuestionIndex: 0,
      followupsUsed: 2, // already at max_followups
      recentMessages: [],
      candidateAnswer: 'I built a distributed cache.',
    },
    router,
  );
  // Code invariant must override model's follow_up into next_question
  assert.equal(turn.decision.action, 'next_question');
  assert.equal(turn.nextQuestionIndex, 1);
  assert.equal(turn.nextFollowupsUsed, 0);
  assert.equal(turn.shouldEnd, false);
});

test('MockInterview routes end-to-end: upload -> analyze -> start -> answer -> finish -> report -> feedback -> delete', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prismcode-mi-'));
  const store = new MockInterviewStore(path.join(tmpDir, 'mock_interviews.json'));
  const aiRepo = new JsonAiRepository(path.join(tmpDir, 'ai_store.json'));
  await aiRepo.init();

  const router = new ModelRouter({
    gemini: makeMockProvider((params) => {
      if (params.systemStaticPrefix.includes('precise resume parser')) {
        return JSON.stringify({
          name: 'Test Candidate',
          contact: { email: 't@example.com', phone: '', links: [] },
          summary: 'Engineer',
          education: [],
          experience: [{ company: 'BetaCorp', title: 'SWE', dates: '2025', bullets: ['Scaled queue to 10k rps'] }],
          projects: [],
          skills: ['TypeScript', 'PostgreSQL'],
          certifications: [],
        });
      }
      if (params.systemStaticPrefix.includes('ATS reviewer')) {
        return JSON.stringify({
          ats_score: 84,
          section_feedback: [{ section: 'Experience', issues: ['Add more metrics'], suggestions: ['Quantify latency'] }],
          bullet_rewrites: [{ original: 'Scaled queue', improved: 'Scaled queue to 10k rps with 99.9% SLA', why: 'Adds impact' }],
          missing_sections: [],
          jd_match: { score: 78, matched_keywords: ['TypeScript'], missing_keywords: ['Redis'] },
          top_priorities: ['Add Redis experience', 'Quantify latency', 'Highlight ownership'],
        });
      }
      if (params.systemStaticPrefix.includes('designing a realistic')) {
        return JSON.stringify({
          opening_greeting: 'Hi Test Candidate, thanks for joining.',
          questions: [
            { id: 1, text: 'Tell me about scaling the queue at BetaCorp.', phase: 'resume_deep_dive', category: 'resume_based', what_good_looks_like: 'Throughput & bottlenecks', max_followups: 1 },
            { id: 2, text: 'How do you handle dead-letter queues?', phase: 'technical_depth', category: 'role_based', what_good_looks_like: 'Retries & idempotency', max_followups: 1 },
            { id: 3, text: 'Tell me about a production incident you owned.', phase: 'behavioral_ownership', category: 'behavioral', what_good_looks_like: 'STAR + blameless postmortem', max_followups: 1 },
            { id: 4, text: 'What questions do you have for me?', phase: 'candidate_qa', category: 'candidate_qa', what_good_looks_like: 'Thoughtful role questions', max_followups: 0 },
          ],
        });
      }
      if (params.systemStaticPrefix.includes('professional interviewer')) {
        return JSON.stringify({ action: 'next_question', message: 'Thanks! Next: How do you handle dead-letter queues?', reason: 'clear' });
      }
      if (params.systemStaticPrefix.includes('interview evaluator')) {
        return JSON.stringify({
          scores: { relevance: 8, structure: 8, specificity: 10, clarity: 8 },
          strengths: ['Mentioned 10k rps scale'],
          gaps: ['Could detail backpressure'],
          evidence_quotes: ['Scaled the queue to 10k rps using partitioned consumers'],
          improved_answer: 'At BetaCorp, I scaled the queue to 10k rps using partitioned consumers and idempotent retries.',
        });
      }
      return JSON.stringify({
        overall_score: 5.0,
        hire_signal: 'hire',
        summary: 'Strong technical depth grounded in BetaCorp experience. Practice feedback only.',
        top_strengths: ['Concrete throughput metrics', 'Clear communication'],
        top_improvements: ['Cover backpressure', 'Expand on observability', 'Add trade-off analysis'],
        practice_next: 'Run a System Design full loop.',
      });
    }),
  });

  const app = express();
  app.use(express.json());
  let currentUserId = 'user-1';
  app.use((req, _res, next) => {
    req.user = { id: currentUserId, email: 'u1@example.com', name: 'U1', role: 'user', plan: 'free', isActive: true };
    next();
  });
  app.use('/api/mock-interview', createMockInterviewRouter({ store, router, aiRepo }));
  app.use(errorHandler);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}/api/mock-interview`;

  try {
    // 1. Upload TXT resume
    const form = new FormData();
    form.append('resume', new Blob(['Test Candidate\nSoftware Engineer at BetaCorp\nScaled queue to 10k rps using TypeScript and PostgreSQL.\nt@example.com | +91 98765 43210 | linkedin.com/in/test'], { type: 'text/plain' }), 'resume.txt');
    const upRes = await fetch(`${base}/resume/upload`, { method: 'POST', body: form });
    assert.equal(upRes.status, 201);
    const { resume } = await upRes.json() as { resume: { id: string; parsed: Record<string, unknown> } };
    assert.equal('contact' in resume.parsed, false);
    assert.equal(JSON.stringify(resume.parsed).includes('98765'), false);
    assert.equal(JSON.stringify(resume.parsed).includes('linkedin.com'), false);

    // 2. Analyze with JD
    const anRes = await fetch(`${base}/resume/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeId: resume.id, jobDescription: 'Looking for TypeScript and Redis engineer.' }),
    });
    assert.equal(anRes.status, 200);
    const anJson = await anRes.json() as { resume: { analysis: { ats_score: number; jd_match: { score: number } } } };
    assert.equal(anJson.resume.analysis.ats_score, 84);
    assert.equal(anJson.resume.analysis.jd_match.score, 78);

    // 3. Prepare a live voice interview
    const prepareRes = await fetch(`${base}/live/prepare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeId: resume.id, role: 'Backend Engineer', level: 'mid', interviewType: 'mixed' }),
    });
    assert.equal(prepareRes.status, 201);
    const prepareJson = await prepareRes.json() as { session: { id: string }; liveContextId: string };
    const sid = prepareJson.session.id;
    assert.ok(prepareJson.liveContextId);

    // 4. Complete with a captured live transcript
    const completeRes = await fetch(`${base}/${sid}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: [
          { role: 'interviewer', content: 'Tell me about scaling the queue at BetaCorp.' },
          { role: 'candidate', content: 'Scaled the queue to 10k rps using partitioned consumers.' },
        ],
      }),
    });
    assert.equal(completeRes.status, 200);

    // 5. Cross-user isolation check
    currentUserId = 'user-2';
    const otherRes = await fetch(`${base}/${sid}`);
    assert.equal(otherRes.status, 404);
    currentUserId = 'user-1';

    // 6. Finish & Report
    const finRes = await fetch(`${base}/${sid}/finish`, { method: 'POST' });
    assert.equal(finRes.status, 200);
    const finJson = await finRes.json() as { report: { scoreScale: number; overall: { overall_score: number } }; evaluations: Array<{ evaluation: { scores: { relevance: number; specificity: number }; evidence_quotes: string[] } }> };
    assert.equal(finJson.report.scoreScale, 10);
    assert.equal(finJson.report.overall.overall_score, 8.5);
    assert.equal(finJson.evaluations[0].evaluation.scores.relevance, 8);
    assert.equal(finJson.evaluations[0].evaluation.scores.specificity, 10);
    assert.equal(finJson.evaluations[0].evaluation.evidence_quotes.length, 1);

    // 7. Submit Beta Feedback
    const fbRes = await fetch(`${base}/report/${sid}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ realism: 5, usefulness: 5, confusingPart: 'None', wouldUseAgain: 'yes', wantedNext: 'Voice' }),
    });
    assert.equal(fbRes.status, 200);

    // 8. Delete session & resume
    const delSess = await fetch(`${base}/${sid}`, { method: 'DELETE' });
    assert.equal(delSess.status, 200);
    const delRes = await fetch(`${base}/resume/${resume.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
  } finally {
    server.closeAllConnections?.();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
