import { apiFetch, apiRequest } from '../lib/api';

export interface LiveCoachVoice {
  id: string;
  name: string;
  description?: string;
  language?: string;
  accent?: string;
  style?: string;
}

export function getLiveCoachVoices(search: string, page: number, selected: string, signal: AbortSignal) {
  const query = new URLSearchParams({ search, page: String(page), selected });
  return apiRequest<{
    voices: LiveCoachVoice[];
    hasNextPage: boolean;
    defaultVoice: string;
    selectedVoice: LiveCoachVoice | null;
  }>(`/ai/live/voices?${query}`, { signal, silent: true });
}

export type CoachMode = 'learn' | 'fix' | 'explain_trace' | 'mastery' | 'find_bug' | 'repo_fix' | 'role_specific';
export type AiMode = CoachMode | 'editor' | 'placement_practice' | 'debrief' | 'concept' | 'site_help' | 'live_coach' | 'autocomplete';
export interface InlineCompletionRequest {
  language: string;
  fileName?: string;
  prefix: string;
  suffix: string;
  completionStyle: 'smart' | 'single_line';
  triggerKind: 'automatic' | 'explicit';
}

export function requestInlineCompletion(payload: InlineCompletionRequest, signal: AbortSignal) {
  return apiRequest<{ completion: string; cached: boolean }>('/ai/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    silent: true,
  });
}

export interface TopicSuggestionItem {
  id: string;
  label: string;
  category: 'Concept' | 'Problem' | 'Path' | 'Feature';
  prompt: string;
}

export interface TopicSuggestResponse {
  onTopic: boolean;
  suggestions: TopicSuggestionItem[];
  cached: boolean;
}

export function requestTopicSuggestions(
  payload: { mode: 'concept' | 'site_help'; query: string },
  signal: AbortSignal,
) {
  return apiRequest<TopicSuggestResponse>('/ai/suggest', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    silent: true,
  });
}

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
  sources?: Array<{ title: string; path: string }>;
  isAssisted: boolean;
  effectiveHintLevel: HintLevel;
  allowedHintLevel: HintLevel;
  maskedSecrets: string[];
  cacheStatus: string;
  usageId?: string;
}

export interface CoachRequest {
  prompt: string;
  problemId?: string;
  language?: string;
  contestId?: string;
  roundId?: string;
  assessmentId?: string;
  completionReceipt?: string;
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
  isProctoredSession?: boolean;
  liveAvailable: boolean;
  liveCoach?: {
    enabled: boolean;
    voiceCreditPerMinute: number;
    screenCreditPerMinute: number;
    supportsDeeperReasoning: boolean;
    maxSessionSeconds: number;
  };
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
  mode: AiMode,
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
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const payload = await response.json().catch(() => null) as (CoachResult & { error?: { message?: string } }) | null;
    if (response.ok && payload && typeof payload.text === 'string') {
      if (payload.text) onDelta(payload.text);
      return payload;
    }
    throw new Error(payload?.error?.message || payload?.text || 'AI coaching is temporarily unavailable.');
  }
  if (!response.body || !contentType.includes('text/event-stream')) {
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
        if (event === 'error') {
          const parsed = JSON.parse(data) as { message?: string };
          throw new Error(parsed.message || 'AI coaching failed mid-stream. Please try again.');
        }
        if (event === 'done') return JSON.parse(data) as CoachResult;
        boundary = /\r?\n\r?\n/.exec(buffer);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
