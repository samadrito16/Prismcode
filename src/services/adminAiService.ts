import { apiRequest } from '../lib/api';
import type { AiMode } from './aiService';

export const modeLabels: Record<AiMode, string> = {
  live_coach: 'Live Coach',
  interview_turn: 'Interactive interviews',
  system_design_review: 'System design scorecards',
  autocomplete: 'AI Tab Autocomplete',
  learn: 'Practice Coach', fix: 'Code Fix', explain_trace: 'Trace Explanation', find_bug: 'Bug Finder',
  repo_fix: 'Repository Fix', mastery: 'Pattern Mastery', role_specific: 'Role-Specific Mentor',
  editor: 'Editor Assistant', placement_practice: 'Placement Practice', debrief: 'Post-Round Debrief',
  concept: 'Concept Q&A', site_help: 'Site Help',
};

interface UsageTotal { requests: number; costMicroUsd: number }
type CacheStatus = 'miss' | 'exact_hit' | 'semantic_hit' | 'pregenerated' | 'canned_refusal';
export const cacheLabels: Record<CacheStatus, string> = {
  miss: 'Miss', exact_hit: 'Exact hit', semantic_hit: 'Semantic hit', pregenerated: 'Pre-generated', canned_refusal: 'Canned refusal',
};
export interface AiControls {
  globalEnabled: boolean;
  dailySpendCapMicroUsd: number;
  disabledModes: Partial<Record<AiMode, boolean>>;
}
export interface AiAdminDashboard {
  summary: {
    totalRequests: number;
    totalCostMicroUsd: number;
    todayCostMicroUsd: number;
    cacheHits: Record<CacheStatus, number>;
    escalationCount: number;
    cachedInputTokens: number;
    byFeature: Record<string, UsageTotal>;
  };
  controls: AiControls;
  serverEnabled: boolean;
  providerAvailable: boolean;
  users: Array<UsageTotal & { userId: string }>;
  recent: Array<{ id: string; userId: string; createdAt: string; feature: string; provider: string;
    cacheStatus: CacheStatus; costMicroUsd: number; escalated: boolean }>;
  asOf: string;
}

export type ReportStatus = 'open' | 'reviewed' | 'converted_to_test' | 'dismissed';
export interface AiReport {
  id: string;
  usageId?: string;
  problemId?: string;
  createdAt: string;
  rating: 'flag' | 'down';
  feature: string;
  reason?: string;
  status: ReportStatus;
  usage?: { sessionId?: string; provider: string; model: string; cacheStatus: CacheStatus; ruleIds: string[]; policyVersion: string };
}

export interface HintQueueEntry { problemId: string; pending: number; title: string; owner: string }
export interface HintDraft { level: number; body: string; reviewedBy: string | null }
export interface HintQuestion { title: string; owner: string; statement: string; constraints: string[]; examples: Array<{ input: string; output: string }> }

const root = '/admin/ai';
const hintPath = (id: string) => '/hints/' + encodeURIComponent(id);
const reportPath = (id: string) => '/reports/' + encodeURIComponent(id);

export const adminAiService = {
  dashboard: (signal: AbortSignal) => apiRequest<AiAdminDashboard>(root + '/dashboard', { signal, silent: true }),
  controls: (patch: Partial<AiControls>) => apiRequest<AiControls>(root + '/controls', { method: 'PATCH', body: JSON.stringify(patch) }),
  reports: (status: ReportStatus, page: number, signal: AbortSignal) =>
    apiRequest<{ items: AiReport[]; more: boolean }>(root + '/reports?status=' + status + '&page=' + page, { signal, silent: true }),
  triage: (report: AiReport, status: Exclude<ReportStatus, 'converted_to_test'>) =>
    apiRequest(root + reportPath(report.id), { method: 'PATCH', body: JSON.stringify({ from: report.status, status }) }),
  exportReport: (report: AiReport) =>
    apiRequest(root + reportPath(report.id) + '/export', { method: 'POST', body: JSON.stringify({ from: report.status }) }),
  hints: (signal: AbortSignal) => apiRequest<HintQueueEntry[]>(root + '/hints', { signal, silent: true }),
  ladder: (id: string, signal: AbortSignal) => apiRequest<HintDraft[]>(root + hintPath(id), { signal, silent: true }),
  question: (id: string, signal: AbortSignal) => apiRequest<HintQuestion>(root + hintPath(id) + '/question', { signal, silent: true }),
  approve: (id: string, { level, body }: HintDraft) =>
    apiRequest(root + hintPath(id) + '/approve', { method: 'POST', body: JSON.stringify({ level, body }) }),
};
