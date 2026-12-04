import { describe, expect, it } from 'vitest';
import { mergeProgressWithServer } from './progressMerge';
import type { ActivityEvent, SubmissionRecord } from '../types';

describe('mergeProgressWithServer', () => {
  it('preserves guest solves as unverified while keeping server solves verified', () => {
    const localSub: SubmissionRecord = {
      id: 'sub-local-1',
      problemId: 'guest-only-prob',
      title: 'Guest Problem',
      difficulty: 'Easy',
      topics: ['Array'],
      outcome: 'accepted',
      language: 'javascript',
      timestamp: '2026-12-03T10:00:00.000Z',
      source: 'local',
    };
    const serverSub: SubmissionRecord = {
      id: 'sub-srv-1',
      problemId: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
      topics: ['Hash Table'],
      outcome: 'accepted',
      language: 'python',
      timestamp: '2026-12-04T10:00:00.000Z',
      source: 'onlinecompiler',
    };
    const localAct: ActivityEvent = {
      id: 'act-local-1',
      problemId: 'guest-only-prob',
      title: 'Guest Problem',
      difficulty: 'Easy',
      topic: 'Array',
      type: 'solved',
      timestamp: '2026-12-03T10:00:00.000Z',
    };

    const merged = mergeProgressWithServer(
      {
        solvedIds: ['two-sum', 'guest-only-prob'],
        submissions: [localSub],
        activityLog: [localAct],
        dailyCompletions: { '2026-12-03': 'two-sum' },
      },
      {
        solvedIds: ['two-sum'],
        dailyCompletions: { '2026-12-04': 'valid-parentheses' },
        submissions: [serverSub],
        activityLog: [],
      },
    );

    expect(merged.verifiedSolvedIds).toEqual(['two-sum']);
    expect(merged.unverifiedSolvedIds).toEqual(['guest-only-prob']);
    expect(merged.solvedIds).toEqual(['two-sum', 'guest-only-prob']);
    expect(merged.submissions.map((s) => s.id)).toEqual(['sub-srv-1', 'sub-local-1']);
    expect(merged.activityLog.map((a) => a.id)).toEqual(['act-local-1']);
    expect(merged.dailyCompletions).toEqual({
      '2026-12-03': 'two-sum',
      '2026-12-04': 'valid-parentheses',
    });
  });
});
