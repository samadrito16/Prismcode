import { apiFetch, apiRequest } from '../lib/api';

export type CoachMode = 'learn' | 'fix' | 'explain_trace' | 'mastery' | 'find_bug' | 'repo_fix' | 'role_specific';
export type AiMode = CoachMode | 'editor' | 'placement_practice' | 'debrief' | 'concept' | 'site_help';
export type HintLevel = 0 | 1 | 2 | 3 | 4;
export type FeedbackRating = 'up' | 'down' | 'flag';
export type StudioTask = 'clue' | 'hint' | 'drill' | 'benchmark' | 'patch';
export interface StudioFile { path: string; content: string }
export interface StudioEdit { path: string; oldText: string; newText: string }

export interface HintLadder {
  allowedHintLevel: HintLevel;
  isAssisted: boolean;
  masteryDiagnosed?: boolean;
  hints: Array<{ level: HintLevel; body: string }>;
}

export interface CoachResult {
  text: string;
  ok: boolean;
  verified: boolean | null;
  suggestedCode?: string | null;
  suggestedEdits?: StudioEdit[];
  isAssisted: boolean;
  effectiveHintLevel: HintLevel;
  allowedHintLevel: HintLevel;
  maskedSecrets: string[];
  cacheStatus: string;
  usageId?: string;
}

interface CoachRequest {
  prompt: string;
  problemId: string;
  language: string;
  code?: string;
  logs?: string;
  studioTask?: StudioTask;
  drillLine?: number;
  files?: StudioFile[];
  requestedHintLevel?: HintLevel;
  confirmAssistedReveal?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface CoachStatus {
  globalEnabled: boolean;
  liveAvailable: boolean;
  disabledModes: Partial<Record<AiMode, boolean>>;
  creditCosts: Record<AiMode, number>;
  credits: { limit: number; used: number; remaining: number };
}

export const getCoachStatus = (signal?: AbortSignal) =>
  apiRequest<CoachStatus>('/ai/status', { signal, silent: true });

export const getHintLadder = (problemId: string, signal?: AbortSignal) =>
  apiRequest<HintLadder>('/ai/hints/' + encodeURIComponent(problemId), { signal, silent: true });

export function recordMasteryCoachDiagnosis(problemId: string, pattern: string, signal?: AbortSignal) {
  return apiRequest('/ai/mastery/' + encodeURIComponent(problemId) + '/diagnosis', {
    method: 'POST',
    body: JSON.stringify({ pattern }),
    signal,
    silent: true,
  });
}

export function recordReviewCoachRun(problemId: string, signal?: AbortSignal) {
  return apiRequest('/ai/review/' + encodeURIComponent(problemId) + '/run', {
    method: 'POST',
    signal,
    silent: true,
  });
}

export function sendCoachFeedback(feedback: {
  usageId?: string;
  feature: CoachMode;
  problemId: string;
  rating: FeedbackRating;
  reason?: string;
}) {
  return apiRequest('/ai/feedback', { method: 'POST', body: JSON.stringify(feedback), silent: true });
}

export async function streamCoach(
  mode: CoachMode,
  request: CoachRequest,
  signal: AbortSignal,
  onDelta: (text: string) => void,
): Promise<CoachResult> {
  const response = await apiFetch('/ai/' + mode, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    body: JSON.stringify(request),
    signal,
    silent: true,
  });
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw new Error('The server did not return a coaching stream.');
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error('The coaching stream ended early. Please try again.');
      buffer += value;
      let boundary = /\r?\n\r?\n/.exec(buffer);
      while (boundary) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const lines = frame.split(/\r?\n/);
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (event === 'delta') onDelta((JSON.parse(data) as { text: string }).text);
        if (event === 'done') return JSON.parse(data) as CoachResult;
        boundary = /\r?\n\r?\n/.exec(buffer);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
