import { apiFetch, apiRequest } from '../lib/api';
import { readCoachEvents } from './aiService';
import type {
  CodingWork, InteractiveKind, InterviewOptions, InterviewSummary, SessionDetail, SystemDesignCanvasState,
} from '../../backend/src/shared/interview/types';

const root = '/interviews/interactive';
const path = (id: string, endpoint: string) => root + '/' + encodeURIComponent(id) + '/' + endpoint;
const json = (body: unknown, method = 'POST') => ({ method, body: JSON.stringify(body), silent: true });

export type InterviewWork = { codingWork: CodingWork } | { canvasState: SystemDesignCanvasState };
export const getInterviewOptions = (signal?: AbortSignal) => apiRequest<InterviewOptions>(root + '/options', { signal, silent: true });
export const listInteractiveInterviews = (signal?: AbortSignal) => apiRequest<InterviewSummary[]>(root, { signal, silent: true });
export const createInteractiveInterview = (body: { kind: InteractiveKind; presetId: string; problemId?: string }) =>
  apiRequest<InterviewSummary>(root, json(body));
export const getInteractiveInterview = (id: string, signal?: AbortSignal) =>
  apiRequest<SessionDetail>(path(id, 'detail'), { signal, silent: true });
export const saveInterviewWork = (id: string, work: InterviewWork, signal?: AbortSignal) =>
  apiRequest<SessionDetail>(path(id, 'work'), { ...json(work, 'PUT'), signal });
export const completeInteractiveInterview = (id: string, work: InterviewWork, signal?: AbortSignal) =>
  apiRequest<SessionDetail>(path(id, 'complete'), { ...json(work), signal });

export async function streamInterviewTurn(id: string, text: string, work: InterviewWork, onDelta: (chunk: string) => void, signal?: AbortSignal) {
  const response = await apiFetch(path(id, 'turn'), { ...json({ ...work, text }), headers: { Accept: 'text/event-stream' }, signal });
  for await (const frame of readCoachEvents(response)) {
    if (frame.event === 'delta') onDelta((frame.data as { text: string }).text);
    if (frame.event === 'done') return frame.data as SessionDetail;
  }
  throw new Error('The interview response ended early. Reload the session before retrying.');
}

export function interviewUrl(kind: InteractiveKind, id: string) {
  return '/interview/' + (kind === 'system_design' ? 'system-design' : 'interactive') + '/' + encodeURIComponent(id);
}
