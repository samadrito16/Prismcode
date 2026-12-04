import type { ServerUserProgressResponse } from '../services/userProgressService';
import type { ActivityEvent, SubmissionRecord } from '../types';

export interface LocalProgressSnapshot {
  solvedIds: string[];
  submissions: SubmissionRecord[];
  activityLog: ActivityEvent[];
  dailyCompletions: Record<string, string>;
}

export interface MergedProgressResult {
  solvedIds: string[];
  verifiedSolvedIds: string[];
  unverifiedSolvedIds: string[];
  submissions: SubmissionRecord[];
  activityLog: ActivityEvent[];
  dailyCompletions: Record<string, string>;
}

/**
 * Merges authenticated server-verified progress with any pre-existing guest
 * localStorage progress, preserving local items while clearly separating
 * server-verified solves from local/unverified solves.
 */
export function mergeProgressWithServer(
  local: LocalProgressSnapshot,
  server: ServerUserProgressResponse,
): MergedProgressResult {
  const verifiedSolvedIds = Array.from(new Set(server.solvedIds ?? []));
  const verifiedSet = new Set(verifiedSolvedIds);
  const unverifiedSolvedIds = Array.from(
    new Set(local.solvedIds.filter((id) => !verifiedSet.has(id))),
  );
  const solvedIds = [...verifiedSolvedIds, ...unverifiedSolvedIds];

  // Merge submissions by id, preferring server records as authoritative
  const subMap = new Map<string, SubmissionRecord>();
  for (const sub of server.submissions ?? []) {
    subMap.set(sub.id, sub);
  }
  for (const sub of local.submissions) {
    if (!subMap.has(sub.id)) {
      subMap.set(sub.id, sub);
    }
  }
  const submissions = Array.from(subMap.values())
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 500);

  // Merge activity log by id
  const actMap = new Map<string, ActivityEvent>();
  for (const ev of server.activityLog ?? []) {
    actMap.set(ev.id, ev);
  }
  for (const ev of local.activityLog) {
    if (!actMap.has(ev.id)) {
      actMap.set(ev.id, ev);
    }
  }
  const activityLog = Array.from(actMap.values())
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 500);

  const dailyCompletions: Record<string, string> = {
    ...local.dailyCompletions,
    ...(server.dailyCompletions ?? {}),
  };

  return {
    solvedIds,
    verifiedSolvedIds,
    unverifiedSolvedIds,
    submissions,
    activityLog,
    dailyCompletions,
  };
}
