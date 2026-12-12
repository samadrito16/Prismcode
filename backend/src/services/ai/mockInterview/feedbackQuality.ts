import type { StoredInterviewReport } from './store.js';

const minimumUsers = 5;

export function summarizeInterviewFeedback(
  reports: readonly Pick<StoredInterviewReport, 'userId' | 'sessionId' | 'itemFeedback'>[],
) {
  const categories = {
    suspectedUnsupportedClaims: new Map<string, Set<string>>(),
    unrealisticQuestions: new Map<string, Set<string>>(),
    unhelpfulCoaching: new Map<string, Set<string>>(),
  };

  for (const report of reports) {
    for (const { targetId, vote, unrealistic } of report.itemFeedback ?? []) {
      if (unrealistic && /^question:(evaluation|message):/.test(targetId)) {
        record(categories.unrealisticQuestions, report);
      }
      if (unrealistic && (
        /^feedback:(evaluation:[^:]+:(strength|gap):\d+|overall:(summary|(strength|improvement):\d+))$/.test(targetId)
      )) {
        record(categories.suspectedUnsupportedClaims, report);
      }
      if (vote === 'down' && targetId.startsWith('feedback:')) {
        record(categories.unhelpfulCoaching, report);
      }
    }
  }

  return {
    minimumUsers,
    affectedSessions: {
      suspectedUnsupportedClaims: countSessions(categories.suspectedUnsupportedClaims),
      unrealisticQuestions: countSessions(categories.unrealisticQuestions),
      unhelpfulCoaching: countSessions(categories.unhelpfulCoaching),
    },
  };
}

function record(
  sessionsByUser: Map<string, Set<string>>,
  { userId, sessionId }: Pick<StoredInterviewReport, 'userId' | 'sessionId'>,
) {
  const sessions = sessionsByUser.get(userId) ?? new Set<string>();
  sessions.add(sessionId);
  sessionsByUser.set(userId, sessions);
}

function countSessions(sessionsByUser: Map<string, Set<string>>): number | null {
  if (sessionsByUser.size < minimumUsers) return null;
  return [...sessionsByUser.values()].reduce((total, sessions) => total + sessions.size, 0);
}
