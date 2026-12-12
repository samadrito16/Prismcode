import { apiRequest } from '../api';

export const questionRoles = ['general', 'frontend', 'backend', 'fullstack'] as const;
export const questionLevels = ['intern', 'junior', 'mid', 'senior', 'staff'] as const;
export const questionFocuses = ['technical', 'system_design', 'behavioral', 'hr'] as const;
export const questionPhases = ['warmup', 'resume_deep_dive', 'technical_depth', 'behavioral_ownership'] as const;
export const questionDifficulties = ['easy', 'medium', 'hard'] as const;

export type QuestionDraft = { question: string; role: typeof questionRoles[number]; topic: string };
type Suggestion = QuestionDraft & { id: string; createdAt: string };
type PersonalSuggestion = Suggestion & { debriefId: string; questionIndex: number };
type Published = QuestionDraft & { id: string; archived: boolean };
export type ReviewDraft = QuestionDraft & {
  level: typeof questionLevels[number];
  focus: typeof questionFocuses[number];
  phase: typeof questionPhases[number];
  difficulty: typeof questionDifficulties[number];
  objective: string;
  strongSignals: string[];
  clarifyProbe: string;
  deepenProbe: string;
  identityReviewed: boolean;
};

const root = '/mock-interview';
const admin = '/admin/interview-question-bank';
const source = (id: string, index: number) => `${root}/debriefs/${encodeURIComponent(id)}/questions/${index}/suggestion`;
export const questionBankApi = {
  listMine: () => apiRequest<{ suggestions: PersonalSuggestion[] }>(`${root}/question-suggestions`),
  preview: (id: string, index: number) => apiRequest<{ question: string }>(source(id, index)),
  submit: (id: string, index: number, draft: QuestionDraft) =>
    apiRequest(source(id, index), { method: 'POST', body: JSON.stringify(draft) }),
  withdraw: (id: string) => apiRequest(`${root}/question-suggestions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listForReview: () => apiRequest<{ suggestions: Suggestion[]; published: Published[] }>(admin),
  approve: (id: string, draft: ReviewDraft) =>
    apiRequest(`${admin}/suggestions/${encodeURIComponent(id)}/approve`, { method: 'POST', body: JSON.stringify(draft) }),
  reject: (id: string) => apiRequest(`${admin}/suggestions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  archive: (id: string) => apiRequest(`${admin}/questions/${encodeURIComponent(id)}/archive`, { method: 'POST' }),
};
