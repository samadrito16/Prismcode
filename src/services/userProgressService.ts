import { apiRequest } from '../lib/api';
import type { ActivityEvent, LocalProfile, SubmissionRecord } from '../types';

export interface ServerUserProgressResponse {
  solvedIds: string[];
  dailyCompletions: Record<string, string>;
  profile?: Partial<LocalProfile>;
  submissions: SubmissionRecord[];
  activityLog: ActivityEvent[];
}

export interface VerifySolveResponse {
  solvedIds: string[];
}

export function fetchUserProgress(signal?: AbortSignal): Promise<ServerUserProgressResponse> {
  return apiRequest<ServerUserProgressResponse>('/user/progress', {
    method: 'GET',
    signal,
    silent: true,
  });
}

export function recordVerifiedSolve(problemId: string): Promise<VerifySolveResponse> {
  return apiRequest<VerifySolveResponse>('/user/progress/solve', {
    method: 'POST',
    body: JSON.stringify({ problemId }),
    silent: true,
  });
}
