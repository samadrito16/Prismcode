import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { aiMinuteLimiter } from '../middleware/rateLimiter.js';
import { extractResumeText } from '../services/ai/interviewResume.js';
import { maskSecretsAndPii } from '../services/ai/gates.js';
import { defaultModelRouter, type ModelRouter } from '../services/ai/providers/router.js';
import { getAiRepository, type AiRepository } from '../services/ai/repository.js';
import { analyzeResumeWithGemini } from '../services/ai/mockInterview/analyzeResume.js';
import { buildReportWithGemini } from '../services/ai/mockInterview/buildReport.js';
import { evaluateAnswerWithGemini } from '../services/ai/mockInterview/evaluateAnswer.js';
import { runNextTurnWithGemini } from '../services/ai/mockInterview/nextTurn.js';
import { parseResumeWithGemini } from '../services/ai/mockInterview/parseResume.js';
import { planInterviewWithGemini } from '../services/ai/mockInterview/planInterview.js';
import type { LlmCallMetrics } from '../services/ai/mockInterview/schemas.js';
import { LiveTranscriptTurnSchema } from '../services/ai/mockInterview/schemas.js';
import { inspectGithubProfile, inspectLinkedinProfile } from '../services/ai/mockInterview/profileInspector.js';
import { buildLiveMockInterviewSystemPrompt } from '../services/ai/mockInterview/prompts.js';
import { storePreparedInterviewPrompt } from '../services/ai/interviewResume.js';
import {
  defaultMockInterviewStore,
  type MockInterviewStore,
  type StoredQuestionEvaluation,
} from '../services/ai/mockInterview/store.js';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const RESUME_DAILY_LIMIT = parseInt(process.env.MOCK_RESUME_DAILY_LIMIT || '10', 10);
const INTERVIEW_DAILY_LIMIT = parseInt(process.env.MOCK_INTERVIEW_DAILY_LIMIT || '5', 10);
const TEST_ACCOUNT_DAILY_LIMIT = 500;

function getEffectiveDailyLimit(user: { role?: string; plan?: string; email?: string } | undefined, baseLimit: number): number {
  if (!user) return baseLimit;
  const isPrivilegedOrTest =
    user.plan === 'premium'
    || user.role === 'admin'
    || /(?:^|[@._-])test/i.test(user.email || '');
  return isPrivilegedOrTest ? Math.max(baseLimit, TEST_ACCOUNT_DAILY_LIMIT) : baseLimit;
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
}).single('resume');

const updateResumeTextSchema = z.object({
  rawText: z.string().trim().min(50, 'Resume text must be at least 50 characters.').max(30_000),
});

const analyzeResumeSchema = z.object({
  resumeId: z.string().uuid(),
  jobDescription: z.string().trim().max(8000).optional(),
});

const startInterviewSchema = z.object({
  resumeId: z.string().uuid().optional(),
  role: z.string().trim().min(2).max(100),
  level: z.enum(['intern', 'junior', 'mid', 'senior', 'staff']),
  interviewType: z.enum(['behavioral', 'technical', 'system_design', 'mixed', 'hr']),
  lengthPreset: z.enum(['focused', 'standard', 'full_loop']).default('standard'),
  jobDescription: z.string().trim().max(8000).optional(),
});

const answerSchema = z.object({
  answer: z.string().trim().max(4000).optional(),
  skip: z.boolean().optional(),
}).refine((v) => v.skip === true || (typeof v.answer === 'string' && v.answer.length > 0), {
  message: 'Provide an answer or choose skip.',
});

const feedbackSchema = z.object({
  realism: z.number().int().min(1).max(5),
  usefulness: z.number().int().min(1).max(5),
  confusingPart: z.string().trim().max(1000).default(''),
  wouldUseAgain: z.enum(['yes', 'maybe', 'no']),
  wantedNext: z.string().trim().max(1000).default(''),
});

const profileInspectSchema = z.object({
  githubUrl: z.string().trim().max(500).optional(),
  linkedinUrl: z.string().trim().max(500).optional(),
});

const livePrepareSchema = z.object({
  resumeId: z.string().uuid().optional(),
  role: z.string().trim().min(2).max(100),
  level: z.enum(['intern', 'junior', 'mid', 'senior', 'staff']),
  interviewType: z.enum(['behavioral', 'technical', 'system_design', 'mixed', 'hr']),
  jobDescription: z.string().trim().max(8000).optional(),
  githubUrl: z.string().trim().max(500).optional(),
  githubSummary: z.unknown().optional(),
  linkedinUrl: z.string().trim().max(500).optional(),
  linkedinText: z.string().trim().max(12000).optional(),
  linkedinSummary: z.unknown().optional(),
});

const liveCompleteSchema = z.object({
  transcript: z.array(LiveTranscriptTurnSchema).min(1).max(300),
});

async function assertAiAvailable(repo: AiRepository, router: ModelRouter): Promise<string> {
  if (!router.hasAnyConfiguredProvider()) {
    throw new AppError('AI provider (GEMINI_API_KEY) is not configured on the server.', 503, 'AI_UNAVAILABLE');
  }
  const flags = await repo.getRuntimeFlags();
  if (!flags.globalEnabled) {
    throw new AppError('AI features are temporarily disabled.', 503, 'AI_DISABLED');
  }
  const todaySpend = await repo.getTodaySpendMicroUsd();
  if (todaySpend >= flags.dailySpendCapMicroUsd) {
    throw new AppError('Daily AI budget cap reached. Please try again tomorrow.', 503, 'AI_BUDGET_REACHED');
  }
  const policy = await repo.upsertPolicyVersion('mock-interview-v1', 'mock-interview-v1');
  return policy.version;
}

async function logUsage(
  repo: AiRepository,
  userId: string,
  sessionId: string | null,
  policyVersion: string,
  metrics: LlmCallMetrics | null,
): Promise<void> {
  if (!metrics || (metrics.inputTokens === 0 && metrics.outputTokens === 0)) return;
  await repo.recordUsage({
    userId,
    sessionId: sessionId ?? undefined,
    feature: 'debrief',
    provider: metrics.provider,
    model: metrics.model,
    tier: metrics.provider === 'gemini' ? 'mid' : 'frontier',
    inputTokens: metrics.inputTokens,
    cachedInputTokens: 0,
    outputTokens: metrics.outputTokens,
    reasoningTokens: 0,
    costMicroUsd: metrics.costMicroUsd,
    cacheStatus: 'miss',
    verified: true,
    escalated: false,
    ruleIds: [],
    policyVersion,
    latencyMs: 0,
  });
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

export function createMockInterviewRouter(deps?: {
  store?: MockInterviewStore;
  router?: ModelRouter;
  aiRepo?: AiRepository;
}): Router {
  const store = deps?.store ?? defaultMockInterviewStore;
  const router = deps?.router ?? defaultModelRouter;
  const getRepo = () => deps?.aiRepo ?? getAiRepository();

  const r = Router();
  r.use(requireAuth);

  // List resumes for current user
  r.get('/resumes', async (req, res, next) => {
    try {
      const resumes = await store.listResumes(req.user!.id);
      res.json({ resumes });
    } catch (err) {
      next(err);
    }
  });

  // Upload & parse resume (PDF / DOCX / TXT, max 5 MB)
  r.post('/resume/upload', aiMinuteLimiter, (req, res, next) => {
    uploadMiddleware(req, res, async (uploadErr) => {
      try {
        if (uploadErr) {
          const msg = uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
            ? 'Resume files must be 5 MB or smaller.'
            : 'Upload one valid PDF, DOCX, or TXT resume at a time.';
          throw new AppError(msg, uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'INVALID_RESUME_UPLOAD');
        }
        if (!req.file) {
          throw new AppError('Choose a resume file to upload.', 400, 'RESUME_REQUIRED');
        }

        const repo = getRepo();
        const policyVersion = await assertAiAvailable(repo, router);
        const quota = await store.reserveDailyLimit(
          req.user!.id,
          'resume_analysis',
          getEffectiveDailyLimit(req.user, RESUME_DAILY_LIMIT),
        );
        if (!quota.allowed) {
          throw new AppError(`Daily resume limit (${quota.limit}/day) reached.`, 429, 'RESUME_DAILY_LIMIT');
        }

        const fileSize = req.file.buffer.length;
        const originalname = req.file.originalname || 'resume.pdf';
        let rawText: string;
        try {
          rawText = await extractResumeText({ buffer: req.file.buffer, originalname });
        } finally {
          req.file.buffer.fill(0);
        }

        const { parsed, metrics } = await parseResumeWithGemini(rawText, router);
        await logUsage(repo, req.user!.id, null, policyVersion, metrics);

        const record = await store.createResume({
          userId: req.user!.id,
          fileName: originalname,
          fileSize,
          rawText,
          parsed,
          analysis: null,
          jobDescription: null,
          costMicroUsd: metrics.costMicroUsd,
        });

        res.status(201).json({ resume: record });
      } catch (err) {
        next(err);
      }
    });
  });

  // Allow user to edit extracted raw text (e.g. odd PDF layout) and re-parse
  r.put('/resume/:id/text', aiMinuteLimiter, async (req, res, next) => {
    try {
      const { rawText } = updateResumeTextSchema.parse(req.body);
      const existing = await store.getResume(req.user!.id, req.params.id);
      if (!existing) throw new AppError('Resume not found.', 404, 'RESUME_NOT_FOUND');

      const repo = getRepo();
      const policyVersion = await assertAiAvailable(repo, router);
      const masked = maskSecretsAndPii(rawText).maskedText;
      const { parsed, metrics } = await parseResumeWithGemini(masked, router);
      await logUsage(repo, req.user!.id, null, policyVersion, metrics);

      const updated = await store.updateResumeRawText(req.user!.id, existing.id, masked, parsed, metrics.costMicroUsd);
      res.json({ resume: updated });
    } catch (err) {
      next(err);
    }
  });

  // Analyze resume (ATS check, section feedback, bullet rewrites, optional JD match)
  r.post('/resume/analyze', aiMinuteLimiter, async (req, res, next) => {
    try {
      const { resumeId, jobDescription } = analyzeResumeSchema.parse(req.body);
      const existing = await store.getResume(req.user!.id, resumeId);
      if (!existing) throw new AppError('Resume not found.', 404, 'RESUME_NOT_FOUND');

      const repo = getRepo();
      const policyVersion = await assertAiAvailable(repo, router);
      const quota = await store.reserveDailyLimit(
        req.user!.id,
        'resume_analysis',
        getEffectiveDailyLimit(req.user, RESUME_DAILY_LIMIT),
      );
      if (!quota.allowed) {
        throw new AppError(`Daily resume analysis limit (${quota.limit}/day) reached.`, 429, 'RESUME_DAILY_LIMIT');
      }

      const maskedJd = jobDescription ? maskSecretsAndPii(jobDescription).maskedText : undefined;
      const { analysis, metrics } = await analyzeResumeWithGemini(existing.parsed, existing.rawText, maskedJd, router);
      await logUsage(repo, req.user!.id, null, policyVersion, metrics);

      const updated = await store.updateResumeAnalysis(
        req.user!.id,
        existing.id,
        analysis,
        maskedJd ?? null,
        metrics.costMicroUsd,
      );
      res.json({ resume: updated });
    } catch (err) {
      next(err);
    }
  });

  r.delete('/resume/:id', async (req, res, next) => {
    try {
      const ok = await store.deleteResume(req.user!.id, req.params.id);
      if (!ok) throw new AppError('Resume not found.', 404, 'RESUME_NOT_FOUND');
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // List sessions + average cost telemetry
  r.get('/sessions', async (req, res, next) => {
    try {
      const [sessions, costMetrics] = await Promise.all([
        store.listSessions(req.user!.id),
        store.getAverageCostMetrics(),
      ]);
      res.json({ sessions, costMetrics });
    } catch (err) {
      next(err);
    }
  });

  r.post('/profile/inspect', aiMinuteLimiter, async (req, res, next) => {
    try {
      const body = profileInspectSchema.parse(req.body);
      const [github, linkedin] = await Promise.all([
        body.githubUrl ? inspectGithubProfile(body.githubUrl).catch((error) => ({
          username: '',
          bio: null,
          company: null,
          publicRepos: 0,
          repos: [],
          status: 'unavailable' as const,
          warning: error instanceof Error ? error.message : 'GitHub profile is unavailable.',
        })) : Promise.resolve(null),
        body.linkedinUrl ? inspectLinkedinProfile(body.linkedinUrl).catch((error) => ({
          status: 'blocked' as const,
          url: body.linkedinUrl!,
          summary: null,
          message: error instanceof Error ? error.message : 'LinkedIn blocked automated access.',
        })) : Promise.resolve(null),
      ]);
      res.json({ github, linkedin });
    } catch (err) {
      next(err);
    }
  });

  r.post('/live/prepare', aiMinuteLimiter, async (req, res, next) => {
    try {
      const body = livePrepareSchema.parse(req.body);
      const repo = getRepo();
      await assertAiAvailable(repo, router);
      const quota = await store.reserveDailyLimit(
        req.user!.id,
        'interview_start',
        getEffectiveDailyLimit(req.user, INTERVIEW_DAILY_LIMIT),
      );
      if (!quota.allowed) {
        throw new AppError(`Daily mock interview limit (${quota.limit}/day) reached.`, 429, 'INTERVIEW_DAILY_LIMIT');
      }

      let parsedResume = null;
      if (body.resumeId) {
        const resume = await store.getResume(req.user!.id, body.resumeId);
        if (!resume) throw new AppError('Selected resume not found.', 404, 'RESUME_NOT_FOUND');
        parsedResume = resume.parsed;
      }
      const maskedJd = body.jobDescription ? maskSecretsAndPii(body.jobDescription).maskedText : undefined;
      const maskedLinkedin = body.linkedinText ? maskSecretsAndPii(body.linkedinText).maskedText : undefined;
      const prompt = buildLiveMockInterviewSystemPrompt({
        role: body.role,
        level: body.level,
        interviewType: body.interviewType,
        jobDescription: maskedJd,
        parsedResume,
        githubSummary: body.githubSummary ?? null,
        linkedinSummary: body.linkedinSummary ?? null,
        linkedinText: maskedLinkedin,
      });

      const liveContextId = storePreparedInterviewPrompt('live-context', req.user!.id, prompt);
      const plan = {
        opening_greeting: `Welcome to your ${body.level} ${body.role} live interview.`,
        questions: [{
          id: 1,
          text: 'Live interview opening question.',
          phase: 'warmup' as const,
          category: 'role_based' as const,
          what_good_looks_like: 'A clear, relevant spoken introduction.',
          max_followups: 3,
        }],
      };
      const created = await store.createSession({
        userId: req.user!.id,
        resumeId: body.resumeId ?? null,
        mode: 'live',
        githubUrl: body.githubUrl ?? null,
        githubSummary: body.githubSummary ?? null,
        linkedinUrl: body.linkedinUrl ?? null,
        linkedinText: maskedLinkedin ?? null,
        maxQuestions: 20,
        role: body.role,
        level: body.level,
        interviewType: body.interviewType,
        lengthPreset: 'full_loop',
        jobDescription: maskedJd ?? null,
        plan,
        currentQuestionIndex: 0,
        followupsUsed: 0,
        status: 'in_progress',
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalCostMicroUsd: 0,
      }, {
        role: 'interviewer',
        content: 'Live interview opening.',
        questionIndex: 0,
        phase: 'warmup',
      });
      res.status(201).json({
        session: created.session,
        liveContextId,
      });
    } catch (err) {
      next(err);
    }
  });

  r.post('/:id/complete', aiMinuteLimiter, async (req, res, next) => {
    try {
      const body = liveCompleteSchema.parse(req.body);
      const data = await store.getSession(req.user!.id, req.params.id);
      if (!data) throw new AppError('Interview session not found.', 404, 'SESSION_NOT_FOUND');
      if (data.session.status !== 'in_progress') {
        throw new AppError('This interview session has already ended.', 409, 'SESSION_ENDED');
      }

      const repo = getRepo();
      const policyVersion = await assertAiAvailable(repo, router);
      const resume = data.session.resumeId ? await store.getResume(req.user!.id, data.session.resumeId) : null;

      const savedTurns = body.transcript.map((turn, index) => {
        const content = turn.role === 'candidate'
          ? maskSecretsAndPii(turn.content).maskedText
          : turn.content;
        return {
          role: turn.role,
          content,
          questionIndex: turn.role === 'interviewer'
            ? 0
            : 0,
          phase: 'warmup' as const,
        };
      });

      const pairs: Array<{ questionText: string; transcript: string }> = [];
      let currentQuestion = 'Live interview question';
      let currentCandidateAnswers: string[] = [];
      for (const turn of body.transcript) {
        if (turn.role === 'interviewer') {
          if (currentCandidateAnswers.length > 0) {
            pairs.push({
              questionText: currentQuestion,
              transcript: `Interviewer: ${currentQuestion}\nCandidate: ${currentCandidateAnswers.join('\nCandidate: ')}`,
            });
          }
          currentQuestion = turn.content;
          currentCandidateAnswers = [];
        } else {
          currentCandidateAnswers.push(maskSecretsAndPii(turn.content).maskedText);
        }
      }
      if (currentCandidateAnswers.length > 0) {
        pairs.push({
          questionText: currentQuestion,
          transcript: `Interviewer: ${currentQuestion}\nCandidate: ${currentCandidateAnswers.join('\nCandidate: ')}`,
        });
      }

      let addedInput = 0;
      let addedOutput = 0;
      let addedCost = 0;
      const evaluationItems: Array<{ questionText: string; transcript: string }> = pairs.length ? pairs : [{
        questionText: 'Live interview overall',
        transcript: body.transcript.map((turn) => `${turn.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${turn.content}`).join('\n'),
      }];
      const evaluated = await mapWithConcurrency(evaluationItems, 3, async (pair, index) => {
        const { evaluation, metrics } = await evaluateAnswerWithGemini({
          role: data.session.role,
          level: data.session.level,
          questionText: pair.questionText,
          whatGoodLooksLike: 'Clear evidence, ownership, technical depth, and concise communication.',
          qaTranscript: pair.transcript,
          parsedResume: resume?.parsed ?? null,
        }, router);
        addedInput += metrics.inputTokens;
        addedOutput += metrics.outputTokens;
        addedCost += metrics.costMicroUsd;
        await logUsage(repo, req.user!.id, data.session.id, policyVersion, metrics);
        return {
          questionIndex: index,
          questionText: pair.questionText,
          phase: 'warmup' as const,
          evaluation,
        };
      });

      const { report: reportOverall, metrics: reportMetrics } = await buildReportWithGemini({
        role: data.session.role,
        level: data.session.level,
        interviewType: data.session.interviewType,
        evaluationsSummary: evaluated.map((evaluation) => ({
          questionIndex: evaluation.questionIndex,
          questionText: evaluation.questionText,
          scores: evaluation.evaluation.scores,
          strengths: evaluation.evaluation.strengths,
          gaps: evaluation.evaluation.gaps,
        })),
      }, router);
      addedInput += reportMetrics.inputTokens;
      addedOutput += reportMetrics.outputTokens;
      addedCost += reportMetrics.costMicroUsd;
      await logUsage(repo, req.user!.id, data.session.id, policyVersion, reportMetrics);

      const saved = await store.saveCompletedLiveSession(
        req.user!.id,
        data.session.id,
        savedTurns,
        evaluated,
        reportOverall,
        addedInput,
        addedOutput,
        addedCost,
      );
      if (!saved) throw new AppError('Interview session not found.', 404, 'SESSION_NOT_FOUND');
      res.json(saved);
    } catch (err) {
      next(err);
    }
  });

  // Start a new mock interview session
  r.post('/start', aiMinuteLimiter, async (req, res, next) => {
    next(new AppError('Text mock interviews are no longer supported. Use live/prepare.', 410, 'TEXT_INTERVIEW_REMOVED'));
  });

  // Get session state & messages (for resume on refresh/disconnect)
  r.get('/:id', async (req, res, next) => {
    try {
      const data = await store.getSession(req.user!.id, req.params.id);
      if (!data) throw new AppError('Interview session not found.', 404, 'SESSION_NOT_FOUND');
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  // Submit candidate answer (or skip) and advance turn engine
  r.post('/:id/answer', aiMinuteLimiter, async (req, res, next) => {
    next(new AppError('Text interview answers are no longer supported.', 410, 'TEXT_INTERVIEW_REMOVED'));
  });

  // Finish interview, evaluate answered questions, and build final report
  r.post('/:id/finish', aiMinuteLimiter, async (req, res, next) => {
    try {
      const existingReport = await store.getReport(req.user!.id, req.params.id);
      if (existingReport) {
        res.json(existingReport);
        return;
      }

      const data = await store.getSession(req.user!.id, req.params.id);
      if (!data) throw new AppError('Interview session not found.', 404, 'SESSION_NOT_FOUND');

      const repo = getRepo();
      const policyVersion = await assertAiAvailable(repo, router);
      const resume = data.session.resumeId ? await store.getResume(req.user!.id, data.session.resumeId) : null;

      // Group messages by questionIndex for questions that have at least one non-skipped candidate answer
      const byQuestion = new Map<number, typeof data.messages>();
      for (const msg of data.messages) {
        const list = byQuestion.get(msg.questionIndex) ?? [];
        list.push(msg);
        byQuestion.set(msg.questionIndex, list);
      }

      const answeredItems: Array<{
        questionIndex: number;
        questionText: string;
        whatGoodLooksLike: string;
        phase: typeof data.session.plan.questions[number]['phase'];
        transcript: string;
      }> = [];

      for (const [qIdx, msgs] of [...byQuestion.entries()].sort((a, b) => a[0] - b[0])) {
        const candidateMsgs = msgs.filter((m) => m.role === 'candidate' && m.content !== '[Skipped question]');
        if (candidateMsgs.length === 0) continue;
        const planned = data.session.plan.questions[qIdx];
        if (!planned) continue;
        const transcript = msgs
          .map((m) => `${m.role === 'interviewer' ? 'Interviewer' : 'Candidate'}: ${m.content}`)
          .join('\n\n');
        answeredItems.push({
          questionIndex: qIdx,
          questionText: planned.text,
          whatGoodLooksLike: planned.what_good_looks_like,
          phase: planned.phase,
          transcript,
        });
      }

      let addedInput = 0;
      let addedOutput = 0;
      let addedCost = 0;

      const evaluated = await mapWithConcurrency(answeredItems, 3, async (item) => {
        const { evaluation, metrics } = await evaluateAnswerWithGemini(
          {
            role: data.session.role,
            level: data.session.level,
            questionText: item.questionText,
            whatGoodLooksLike: item.whatGoodLooksLike,
            qaTranscript: item.transcript,
            parsedResume: resume?.parsed ?? null,
          },
          router,
        );
        addedInput += metrics.inputTokens;
        addedOutput += metrics.outputTokens;
        addedCost += metrics.costMicroUsd;
        await logUsage(repo, req.user!.id, data.session.id, policyVersion, metrics);
        return {
          questionIndex: item.questionIndex,
          questionText: item.questionText,
          phase: item.phase,
          evaluation,
        } satisfies Omit<StoredQuestionEvaluation, 'id' | 'sessionId'>;
      });

      const { report, metrics: reportMetrics } = await buildReportWithGemini(
        {
          role: data.session.role,
          level: data.session.level,
          interviewType: data.session.interviewType,
          evaluationsSummary: evaluated.map((e) => ({
            questionIndex: e.questionIndex,
            questionText: e.questionText,
            scores: e.evaluation.scores,
            strengths: e.evaluation.strengths,
            gaps: e.evaluation.gaps,
          })),
        },
        router,
      );

      addedInput += reportMetrics.inputTokens;
      addedOutput += reportMetrics.outputTokens;
      addedCost += reportMetrics.costMicroUsd;
      await logUsage(repo, req.user!.id, data.session.id, policyVersion, reportMetrics);

      const saved = await store.saveCompletedEvaluationAndReport(
        req.user!.id,
        data.session.id,
        evaluated,
        report,
        addedInput,
        addedOutput,
        addedCost,
      );

      res.json({
        ...saved,
        messages: data.messages,
      });
    } catch (err) {
      next(err);
    }
  });

  // Fetch report
  r.get('/report/:id', async (req, res, next) => {
    try {
      const report = await store.getReport(req.user!.id, req.params.id);
      if (!report) throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  // Submit 5-question beta feedback
  r.post('/report/:id/feedback', async (req, res, next) => {
    try {
      const body = feedbackSchema.parse(req.body);
      const updated = await store.saveReportFeedback(req.user!.id, req.params.id, body);
      if (!updated) throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
      res.json({ report: updated });
    } catch (err) {
      next(err);
    }
  });

  // Delete session & report ("delete my data")
  r.delete('/:id', async (req, res, next) => {
    try {
      const ok = await store.deleteSession(req.user!.id, req.params.id);
      if (!ok) throw new AppError('Interview session not found.', 404, 'SESSION_NOT_FOUND');
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return r;
}

export default createMockInterviewRouter();
