import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { InterviewLengthPreset, InterviewLevel, InterviewType } from './prompts.js';
import { sanitizeParsedResume } from './sanitizeResume.js';
import {
  ParsedResumeSchema,
  type AnswerEvaluation,
  type FinalReport,
  type InterviewPhase,
  type InterviewPlan,
  type ParsedResume,
  type ResumeAnalysis,
} from './schemas.js';

export interface StoredResumeRecord {
  id: string;
  userId: string;
  fileName: string;
  fileSize: number;
  rawText: string;
  parsed: ParsedResume;
  analysis: ResumeAnalysis | null;
  jobDescription: string | null;
  costMicroUsd: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredInterviewSession {
  id: string;
  userId: string;
  resumeId: string | null;
  mode?: 'text' | 'live';
  githubUrl?: string | null;
  githubSummary?: unknown | null;
  linkedinUrl?: string | null;
  linkedinText?: string | null;
  maxQuestions?: number;
  role: string;
  level: InterviewLevel;
  interviewType: InterviewType;
  lengthPreset: InterviewLengthPreset;
  jobDescription: string | null;
  plan: InterviewPlan;
  currentQuestionIndex: number;
  followupsUsed: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostMicroUsd: number;
  startedAt: string;
  endedAt: string | null;
}

export interface StoredInterviewMessage {
  id: string;
  sessionId: string;
  role: 'interviewer' | 'candidate';
  content: string;
  questionIndex: number;
  phase: InterviewPhase;
  createdAt: string;
}

export interface StoredQuestionEvaluation {
  id: string;
  sessionId: string;
  questionIndex: number;
  questionText: string;
  phase: InterviewPhase;
  evaluation: AnswerEvaluation;
}

export interface StoredBetaFeedback {
  realism: number;
  usefulness: number;
  confusingPart: string;
  wouldUseAgain: 'yes' | 'maybe' | 'no';
  wantedNext: string;
  submittedAt: string;
}

export interface StoredInterviewReport {
  id: string;
  sessionId: string;
  userId: string;
  overall: FinalReport;
  scoreScale?: 10;
  totalCostMicroUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  questionCount: number;
  userFeedback: StoredBetaFeedback | null;
  createdAt: string;
}

interface MockInterviewStoreSchema {
  resumes: StoredResumeRecord[];
  sessions: StoredInterviewSession[];
  messages: StoredInterviewMessage[];
  evaluations: StoredQuestionEvaluation[];
  reports: StoredInterviewReport[];
  dailyUsage: Record<string, number>;
}

const EMPTY_STORE = (): MockInterviewStoreSchema => ({
  resumes: [],
  sessions: [],
  messages: [],
  evaluations: [],
  reports: [],
  dailyUsage: {},
});

function toTenPointReport(report: StoredInterviewReport): StoredInterviewReport {
  if (report.scoreScale === 10) return report;
  return {
    ...report,
    scoreScale: 10,
    overall: {
      ...report.overall,
      overall_score: Number((report.overall.overall_score * 2).toFixed(1)),
    },
  };
}

function toTenPointEvaluation(evaluation: StoredQuestionEvaluation): StoredQuestionEvaluation {
  const scores = evaluation.evaluation.scores;
  return {
    ...evaluation,
    evaluation: {
      ...evaluation.evaluation,
      scores: {
        relevance: scores.relevance * 2,
        structure: scores.structure * 2,
        specificity: scores.specificity * 2,
        clarity: scores.clarity * 2,
      },
    },
  };
}

function defaultStorePath(): string {
  if (process.env.MOCK_INTERVIEW_STORE_PATH) {
    return path.resolve(process.env.MOCK_INTERVIEW_STORE_PATH);
  }
  return process.cwd().endsWith('backend')
    ? path.resolve(process.cwd(), 'data', 'mock_interviews.json')
    : path.resolve(process.cwd(), 'backend', 'data', 'mock_interviews.json');
}

export class MockInterviewStore {
  private readonly filePath: string;
  private store: MockInterviewStoreSchema = EMPTY_STORE();
  private loaded = false;
  private lockQueue: Promise<void> = Promise.resolve();

  constructor(customPath?: string) {
    this.filePath = customPath || defaultStorePath();
  }

  private async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.lockQueue;
    let release!: () => void;
    this.lockQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      await this.ensureLoaded();
      return await fn();
    } finally {
      release();
    }
  }

  private sanitizeStoredParsed(parsed: unknown): ParsedResume {
    return sanitizeParsedResume(ParsedResumeSchema.parse(parsed ?? {}));
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.promises.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<MockInterviewStoreSchema>;
      this.store = {
        resumes: Array.isArray(parsed.resumes)
          ? parsed.resumes.map((r) => ({ ...r, parsed: this.sanitizeStoredParsed(r.parsed) }))
          : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        evaluations: Array.isArray(parsed.evaluations) ? parsed.evaluations : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        dailyUsage: parsed.dailyUsage && typeof parsed.dailyUsage === 'object' ? parsed.dailyUsage : {},
      };
    } catch {
      this.store = EMPTY_STORE();
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${randomUUID()}.tmp`;
    await fs.promises.writeFile(tmp, JSON.stringify(this.store, null, 2), { mode: 0o600 });
    await fs.promises.rename(tmp, this.filePath);
  }

  public async reserveDailyLimit(
    userId: string,
    kind: 'resume_analysis' | 'interview_start',
    limit: number,
    now = new Date(),
  ): Promise<{ allowed: boolean; used: number; limit: number }> {
    return this.withLock(async () => {
      const day = now.toISOString().slice(0, 10);
      const key = `${userId}:${kind}:${day}`;
      const used = this.store.dailyUsage[key] ?? 0;
      if (used >= limit) {
        return { allowed: false, used, limit };
      }
      this.store.dailyUsage[key] = used + 1;
      await this.persist();
      return { allowed: true, used: used + 1, limit };
    });
  }

  public async createResume(input: Omit<StoredResumeRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<StoredResumeRecord> {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const record: StoredResumeRecord = {
        ...input,
        parsed: this.sanitizeStoredParsed(input.parsed),
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
      };
      this.store.resumes.unshift(record);
      await this.persist();
      return record;
    });
  }

  public async updateResumeAnalysis(
    userId: string,
    resumeId: string,
    analysis: ResumeAnalysis,
    jobDescription: string | null,
    addedCostMicroUsd: number,
  ): Promise<StoredResumeRecord | null> {
    return this.withLock(async () => {
      const record = this.store.resumes.find((r) => r.id === resumeId && r.userId === userId);
      if (!record) return null;
      record.analysis = analysis;
      record.jobDescription = jobDescription;
      record.costMicroUsd += addedCostMicroUsd;
      record.updatedAt = new Date().toISOString();
      await this.persist();
      return record;
    });
  }

  public async updateResumeRawText(
    userId: string,
    resumeId: string,
    rawText: string,
    parsed: ParsedResume,
    addedCostMicroUsd: number,
  ): Promise<StoredResumeRecord | null> {
    return this.withLock(async () => {
      const record = this.store.resumes.find((r) => r.id === resumeId && r.userId === userId);
      if (!record) return null;
      record.rawText = rawText;
      record.parsed = this.sanitizeStoredParsed(parsed);
      record.analysis = null;
      record.costMicroUsd += addedCostMicroUsd;
      record.updatedAt = new Date().toISOString();
      await this.persist();
      return record;
    });
  }

  public async getResume(userId: string, resumeId: string): Promise<StoredResumeRecord | null> {
    return this.withLock(async () => {
      return this.store.resumes.find((r) => r.id === resumeId && r.userId === userId) ?? null;
    });
  }

  public async listResumes(userId: string): Promise<StoredResumeRecord[]> {
    return this.withLock(async () => {
      return this.store.resumes.filter((r) => r.userId === userId);
    });
  }

  public async deleteResume(userId: string, resumeId: string): Promise<boolean> {
    return this.withLock(async () => {
      const before = this.store.resumes.length;
      this.store.resumes = this.store.resumes.filter((r) => !(r.id === resumeId && r.userId === userId));
      if (this.store.resumes.length === before) return false;
      await this.persist();
      return true;
    });
  }

  public async createSession(
    input: Omit<StoredInterviewSession, 'id' | 'startedAt' | 'endedAt'>,
    initialMessage: Omit<StoredInterviewMessage, 'id' | 'sessionId' | 'createdAt'>,
  ): Promise<{ session: StoredInterviewSession; messages: StoredInterviewMessage[] }> {
    return this.withLock(async () => {
      const now = new Date().toISOString();
      const session: StoredInterviewSession = {
        ...input,
        id: randomUUID(),
        startedAt: now,
        endedAt: null,
      };
      const message: StoredInterviewMessage = {
        ...initialMessage,
        id: randomUUID(),
        sessionId: session.id,
        createdAt: now,
      };
      this.store.sessions.unshift(session);
      this.store.messages.push(message);
      await this.persist();
      return { session, messages: [message] };
    });
  }

  public async getSession(userId: string, sessionId: string): Promise<{
    session: StoredInterviewSession;
    messages: StoredInterviewMessage[];
  } | null> {
    return this.withLock(async () => {
      const session = this.store.sessions.find((s) => s.id === sessionId && s.userId === userId);
      if (!session) return null;
      const messages = this.store.messages.filter((m) => m.sessionId === sessionId);
      return { session, messages };
    });
  }

  public async listSessions(userId: string): Promise<Array<StoredInterviewSession & {
    messageCount: number;
    reportSummary: { overallScore: number; hireSignal: FinalReport['hire_signal'] } | null;
  }>> {
    return this.withLock(async () => {
      const userSessions = this.store.sessions.filter((s) => s.userId === userId);
      return userSessions.map((s) => {
        const messageCount = this.store.messages.filter((m) => m.sessionId === s.id).length;
        const report = this.store.reports.find((r) => r.sessionId === s.id && r.userId === userId);
        return {
          ...s,
          messageCount,
          reportSummary: report
            ? { overallScore: report.overall.overall_score, hireSignal: report.overall.hire_signal }
            : null,
        };
      });
    });
  }

  public async appendTurnMessages(
    userId: string,
    sessionId: string,
    candidateMessage: Omit<StoredInterviewMessage, 'id' | 'sessionId' | 'createdAt'>,
    interviewerMessage: Omit<StoredInterviewMessage, 'id' | 'sessionId' | 'createdAt'>,
    patch: {
      currentQuestionIndex: number;
      followupsUsed: number;
      status: StoredInterviewSession['status'];
      addedInputTokens: number;
      addedOutputTokens: number;
      addedCostMicroUsd: number;
    },
  ): Promise<{ session: StoredInterviewSession; messages: StoredInterviewMessage[] } | null> {
    return this.withLock(async () => {
      const session = this.store.sessions.find((s) => s.id === sessionId && s.userId === userId);
      if (!session) return null;
      const t1 = new Date().toISOString();
      const cand: StoredInterviewMessage = {
        ...candidateMessage,
        id: randomUUID(),
        sessionId,
        createdAt: t1,
      };
      const t2 = new Date(Date.now() + 1).toISOString();
      const inter: StoredInterviewMessage = {
        ...interviewerMessage,
        id: randomUUID(),
        sessionId,
        createdAt: t2,
      };
      this.store.messages.push(cand, inter);
      session.currentQuestionIndex = patch.currentQuestionIndex;
      session.followupsUsed = patch.followupsUsed;
      session.status = patch.status;
      session.totalInputTokens += patch.addedInputTokens;
      session.totalOutputTokens += patch.addedOutputTokens;
      session.totalCostMicroUsd += patch.addedCostMicroUsd;
      if (patch.status === 'completed') {
        session.endedAt = t2;
      }
      await this.persist();
      const messages = this.store.messages.filter((m) => m.sessionId === sessionId);
      return { session, messages };
    });
  }

  public async saveCompletedEvaluationAndReport(
    userId: string,
    sessionId: string,
    evaluations: Array<Omit<StoredQuestionEvaluation, 'id' | 'sessionId'>>,
    reportOverall: FinalReport,
    addedInputTokens: number,
    addedOutputTokens: number,
    addedCostMicroUsd: number,
  ): Promise<{
    session: StoredInterviewSession;
    evaluations: StoredQuestionEvaluation[];
    report: StoredInterviewReport;
  } | null> {
    return this.withLock(async () => {
      const session = this.store.sessions.find((s) => s.id === sessionId && s.userId === userId);
      if (!session) return null;
      session.status = 'completed';
      session.endedAt ??= new Date().toISOString();
      session.totalInputTokens += addedInputTokens;
      session.totalOutputTokens += addedOutputTokens;
      session.totalCostMicroUsd += addedCostMicroUsd;

      this.store.evaluations = this.store.evaluations.filter((e) => e.sessionId !== sessionId);
      const savedEvals: StoredQuestionEvaluation[] = evaluations.map((e) => ({
        ...e,
        id: randomUUID(),
        sessionId,
      }));
      this.store.evaluations.push(...savedEvals);

      this.store.reports = this.store.reports.filter((r) => r.sessionId !== sessionId);
      const report: StoredInterviewReport = {
        id: randomUUID(),
        sessionId,
        userId,
        overall: reportOverall,
        scoreScale: 10,
        totalCostMicroUsd: session.totalCostMicroUsd,
        totalInputTokens: session.totalInputTokens,
        totalOutputTokens: session.totalOutputTokens,
        questionCount: savedEvals.length,
        userFeedback: null,
        createdAt: new Date().toISOString(),
      };
      this.store.reports.unshift(report);
      await this.persist();
      return { session, evaluations: savedEvals, report };
    });
  }

  public async saveCompletedLiveSession(
    userId: string,
    sessionId: string,
    messages: Array<Omit<StoredInterviewMessage, 'id' | 'sessionId' | 'createdAt'>>,
    evaluations: Array<Omit<StoredQuestionEvaluation, 'id' | 'sessionId'>>,
    reportOverall: FinalReport,
    addedInputTokens: number,
    addedOutputTokens: number,
    addedCostMicroUsd: number,
  ): Promise<{
    session: StoredInterviewSession;
    evaluations: StoredQuestionEvaluation[];
    report: StoredInterviewReport;
    messages: StoredInterviewMessage[];
  } | null> {
    return this.withLock(async () => {
      const session = this.store.sessions.find((s) => s.id === sessionId && s.userId === userId);
      if (!session) return null;
      session.status = 'completed';
      session.mode = 'live';
      session.endedAt ??= new Date().toISOString();
      session.totalInputTokens += addedInputTokens;
      session.totalOutputTokens += addedOutputTokens;
      session.totalCostMicroUsd += addedCostMicroUsd;

      this.store.messages = this.store.messages.filter((m) => m.sessionId !== sessionId);
      const now = Date.now();
      const savedMessages = messages.map((message, index) => ({
        ...message,
        id: randomUUID(),
        sessionId,
        createdAt: new Date(now + index).toISOString(),
      }));
      this.store.messages.push(...savedMessages);

      this.store.evaluations = this.store.evaluations.filter((e) => e.sessionId !== sessionId);
      const savedEvals = evaluations.map((evaluation) => ({
        ...evaluation,
        id: randomUUID(),
        sessionId,
      }));
      this.store.evaluations.push(...savedEvals);

      this.store.reports = this.store.reports.filter((r) => r.sessionId !== sessionId);
      const report: StoredInterviewReport = {
        id: randomUUID(),
        sessionId,
        userId,
        overall: reportOverall,
        scoreScale: 10,
        totalCostMicroUsd: session.totalCostMicroUsd,
        totalInputTokens: session.totalInputTokens,
        totalOutputTokens: session.totalOutputTokens,
        questionCount: savedEvals.length,
        userFeedback: null,
        createdAt: new Date().toISOString(),
      };
      this.store.reports.unshift(report);
      await this.persist();
      return { session, evaluations: savedEvals, report, messages: savedMessages };
    });
  }

  public async getReport(userId: string, sessionId: string): Promise<{
    session: StoredInterviewSession;
    evaluations: StoredQuestionEvaluation[];
    report: StoredInterviewReport;
    messages: StoredInterviewMessage[];
  } | null> {
    return this.withLock(async () => {
      const session = this.store.sessions.find((s) => s.id === sessionId && s.userId === userId);
      const report = this.store.reports.find((r) => r.sessionId === sessionId && r.userId === userId);
      if (!session || !report) return null;
      const evaluations = this.store.evaluations
        .filter((e) => e.sessionId === sessionId)
        .sort((a, b) => a.questionIndex - b.questionIndex);
      const messages = this.store.messages.filter((m) => m.sessionId === sessionId);
      const isLegacyScale = report.scoreScale !== 10;
      return {
        session,
        evaluations: isLegacyScale ? evaluations.map(toTenPointEvaluation) : evaluations,
        report: toTenPointReport(report),
        messages,
      };
    });
  }

  public async saveReportFeedback(
    userId: string,
    sessionId: string,
    feedback: Omit<StoredBetaFeedback, 'submittedAt'>,
  ): Promise<StoredInterviewReport | null> {
    return this.withLock(async () => {
      const report = this.store.reports.find((r) => r.sessionId === sessionId && r.userId === userId);
      if (!report) return null;
      report.userFeedback = {
        ...feedback,
        submittedAt: new Date().toISOString(),
      };
      await this.persist();
      return toTenPointReport(report);
    });
  }

  public async deleteSession(userId: string, sessionId: string): Promise<boolean> {
    return this.withLock(async () => {
      const before = this.store.sessions.length;
      this.store.sessions = this.store.sessions.filter((s) => !(s.id === sessionId && s.userId === userId));
      if (this.store.sessions.length === before) return false;
      this.store.messages = this.store.messages.filter((m) => m.sessionId !== sessionId);
      this.store.evaluations = this.store.evaluations.filter((e) => e.sessionId !== sessionId);
      this.store.reports = this.store.reports.filter((r) => r.sessionId !== sessionId);
      await this.persist();
      return true;
    });
  }

  public async getAverageCostMetrics(): Promise<{
    completedInterviews: number;
    averageCostMicroUsd: number;
  }> {
    return this.withLock(async () => {
      const completed = this.store.reports;
      if (completed.length === 0) return { completedInterviews: 0, averageCostMicroUsd: 0 };
      const sum = completed.reduce((acc, r) => acc + r.totalCostMicroUsd, 0);
      return {
        completedInterviews: completed.length,
        averageCostMicroUsd: Math.round(sum / completed.length),
      };
    });
  }
}

export const defaultMockInterviewStore = new MockInterviewStore();
