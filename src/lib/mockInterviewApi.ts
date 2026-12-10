import { apiRequest } from './api';

export type InterviewLengthPreset = 'focused' | 'standard' | 'full_loop';
export type InterviewLevel = 'intern' | 'junior' | 'mid' | 'senior' | 'staff';
export type InterviewType = 'behavioral' | 'technical' | 'system_design' | 'mixed' | 'hr';
export type InterviewPhase =
  | 'warmup'
  | 'resume_deep_dive'
  | 'technical_depth'
  | 'behavioral_ownership'
  | 'candidate_qa';

export interface ParsedResume {
  name: string;
  summary: string | null;
  education: Array<{ institution: string; degree: string; years: string; grade: string }>;
  experience: Array<{ company: string; title: string; dates: string; bullets: string[] }>;
  projects: Array<{ name: string; tech: string[]; bullets: string[] }>;
  skills: string[];
  certifications: string[];
}

export interface ResumeAnalysis {
  ats_score: number;
  section_feedback: Array<{ section: string; issues: string[]; suggestions: string[] }>;
  bullet_rewrites: Array<{ original: string; improved: string; why: string }>;
  missing_sections: string[];
  jd_match: { score: number; matched_keywords: string[]; missing_keywords: string[] } | null;
  top_priorities: string[];
}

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

export interface PlannedQuestion {
  id: number;
  text: string;
  phase: InterviewPhase;
  category: 'resume_based' | 'role_based' | 'behavioral' | 'system_design' | 'candidate_qa';
  what_good_looks_like: string;
  max_followups: number;
}

export interface StoredInterviewSession {
  id: string;
  userId: string;
  resumeId: string | null;
  role: string;
  level: InterviewLevel;
  interviewType: InterviewType;
  lengthPreset: InterviewLengthPreset;
  jobDescription: string | null;
  plan: { opening_greeting: string; questions: PlannedQuestion[] };
  currentQuestionIndex: number;
  followupsUsed: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostMicroUsd: number;
  startedAt: string;
  endedAt: string | null;
  mode?: 'text' | 'live';
  githubUrl?: string | null;
  githubSummary?: unknown | null;
  linkedinUrl?: string | null;
  linkedinText?: string | null;
  messageCount?: number;
  reportSummary?: { overallScore: number; hireSignal: string } | null;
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

export interface AnswerEvaluation {
  scores: { relevance: number; structure: number; specificity: number; clarity: number };
  strengths: string[];
  gaps: string[];
  evidence_quotes: string[];
  improved_answer: string;
}

export interface StoredQuestionEvaluation {
  id: string;
  sessionId: string;
  questionIndex: number;
  questionText: string;
  phase: InterviewPhase;
  evaluation: AnswerEvaluation;
}

export interface StoredInterviewReport {
  id: string;
  sessionId: string;
  userId: string;
  overall: {
    overall_score: number;
    hire_signal: 'strong_hire' | 'hire' | 'lean_hire' | 'lean_no_hire' | 'no_hire';
    summary: string;
    top_strengths: string[];
    top_improvements: string[];
    practice_next: string;
  };
  scoreScale?: 10;
  totalCostMicroUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  questionCount: number;
  userFeedback: {
    realism: number;
    usefulness: number;
    confusingPart: string;
    wouldUseAgain: 'yes' | 'maybe' | 'no';
    wantedNext: string;
    submittedAt: string;
  } | null;
  createdAt: string;
}

export const mockInterviewApi = {
  listResumes: () => apiRequest<{ resumes: StoredResumeRecord[] }>('/mock-interview/resumes'),

  uploadResume: (file: File) => {
    const form = new FormData();
    form.append('resume', file);
    return apiRequest<{ resume: StoredResumeRecord }>('/mock-interview/resume/upload', {
      method: 'POST',
      body: form,
    });
  },

  updateResumeText: (resumeId: string, rawText: string) =>
    apiRequest<{ resume: StoredResumeRecord }>(`/mock-interview/resume/${encodeURIComponent(resumeId)}/text`, {
      method: 'PUT',
      body: JSON.stringify({ rawText }),
    }),

  analyzeResume: (resumeId: string) =>
    apiRequest<{ resume: StoredResumeRecord }>('/mock-interview/resume/analyze', {
      method: 'POST',
      body: JSON.stringify({ resumeId }),
    }),

  deleteResume: (resumeId: string) =>
    apiRequest<{ deleted: boolean }>(`/mock-interview/resume/${encodeURIComponent(resumeId)}`, {
      method: 'DELETE',
    }),

  listSessions: () =>
    apiRequest<{
      sessions: StoredInterviewSession[];
      costMetrics: { completedInterviews: number; averageCostMicroUsd: number };
    }>('/mock-interview/sessions'),

  getSession: (sessionId: string) =>
    apiRequest<{ session: StoredInterviewSession; messages: StoredInterviewMessage[] }>(
      `/mock-interview/${encodeURIComponent(sessionId)}`,
    ),

  inspectProfiles: (payload: { githubUrl?: string; linkedinUrl?: string }) =>
    apiRequest<{
      github: {
        username: string;
        bio: string | null;
        company: string | null;
        publicRepos: number;
        repos: Array<{ name: string; description: string | null; language: string | null; stars: number; topics: string[]; readmeExcerpt: string }>;
        status: 'ok' | 'unavailable';
        warning?: string;
      } | null;
      linkedin: { status: 'ok' | 'blocked'; url: string; summary: string | null; message: string } | null;
    }>('/mock-interview/profile/inspect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  prepareLiveInterview: (payload: {
    resumeId?: string;
    role: string;
    level: InterviewLevel;
    interviewType: InterviewType;
    jobDescription?: string;
    githubUrl?: string;
    githubSummary?: unknown;
    linkedinUrl?: string;
    linkedinText?: string;
    linkedinSummary?: unknown;
  }) =>
    apiRequest<{ session: StoredInterviewSession; liveContextId: string }>('/mock-interview/live/prepare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeLiveInterview: (
    sessionId: string,
    transcript: Array<{ role: 'interviewer' | 'candidate'; content: string; timestamp?: number }>,
  ) =>
    apiRequest<{
      session: StoredInterviewSession;
      evaluations: StoredQuestionEvaluation[];
      report: StoredInterviewReport;
      messages: StoredInterviewMessage[];
    }>(`/mock-interview/${encodeURIComponent(sessionId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ transcript }),
    }),

  getReport: (sessionId: string) =>
    apiRequest<{
      session: StoredInterviewSession;
      evaluations: StoredQuestionEvaluation[];
      report: StoredInterviewReport;
      messages: StoredInterviewMessage[];
    }>(`/mock-interview/report/${encodeURIComponent(sessionId)}`),

  submitFeedback: (
    sessionId: string,
    feedback: {
      realism: number;
      usefulness: number;
      confusingPart: string;
      wouldUseAgain: 'yes' | 'maybe' | 'no';
      wantedNext: string;
    },
  ) =>
    apiRequest<{ report: StoredInterviewReport }>(`/mock-interview/report/${encodeURIComponent(sessionId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify(feedback),
    }),

  deleteSession: (sessionId: string) =>
    apiRequest<{ deleted: boolean }>(`/mock-interview/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
};
