import { findCatalogProblem } from '../../data/questionCatalog.js';
import { db } from '../../db/database.js';
import { resolveEffectiveUserPlan } from '../entitlements.js';
import { readPlacementGrade } from '../placementVerification.js';
import type { PublicUser } from '../../types/index.js';
import type { AiMode, HintLevel, ServerFacts } from './types.js';
import { getStudioChallenge } from './catalogLoader.js';

export const CONSTITUTION_VERSION = '1.0.0';

const L2_UNLOCK_MINUTES = 5;

export interface ServerFactsInput {
  user?: PublicUser | null;
  catalogUserId: string;
  mode: AiMode;
  problemId?: string;
  contestId?: string;
  roundId?: string;
  assessmentId?: string;
  gradeReceipt?: string;
  requestedHintLevel?: HintLevel;
  confirmAssistedReveal?: boolean;
  masteryDiagnosed?: boolean;
  language?: string;
  nowMs?: number;
}

/**
 * Computes authoritative server-side facts from DB and catalog data.
 * Integrity locks, user plan, and hint-ladder levels are NEVER trusted from request payloads.
 */
export async function loadServerFacts(input: ServerFactsInput): Promise<ServerFacts> {
  const now = input.nowMs ?? Date.now();
  const userPlan = resolveEffectiveUserPlan(input.user);
  const isAuthenticated = Boolean(input.user);
  const isAdmin = input.user?.role === 'admin';
  const userId = input.user?.id || input.catalogUserId;
  const studio = getStudioChallenge(input.problemId);
  const problemId = studio?.entry.id ?? input.problemId;
  const problemOwner = studio?.owner ?? (problemId ? findCatalogProblem(problemId)?.owner : undefined);

  let integrityLock = false;
  let integrityReason: string | undefined;

  // 1. Contest proctoring lock (Rule N2)
  if (input.contestId || problemOwner === 'contest') {
    const contest = input.contestId
      ? db.getContestById(input.contestId)
      : input.problemId
      ? db.getContestOwningProblem(input.problemId)
      : undefined;

    const contestCompleted = Boolean(
      contest && (contest.status === 'completed' || now > Date.parse(contest.endTime)),
    );

    if (!contest || !contestCompleted) {
      integrityLock = true;
      integrityReason = 'AI help is off during this contest so it stays fair for everyone. Once it ends, I can help you review the problems.';
    } else if (
      input.problemId &&
      !contest.problems.some((entry) => entry.problemId === input.problemId)
    ) {
      integrityLock = true;
      integrityReason = 'This question does not match the completed contest context.';
    }
  }

  // 2. Live technical interview proctoring lock (Rule N2)
  if (!integrityLock && (input.roundId || problemOwner === 'interview')) {
    const round = input.roundId ? db.getInterviewRound(input.roundId) : undefined;
    const isCompletedOwnedRound = Boolean(
      round &&
        round.userId === input.catalogUserId &&
        (Boolean(round.completedAt) || round.expiresAt < now),
    );
    const problemInRound = !input.problemId || Boolean(round?.questions.some((q) => q.id === input.problemId));

    if (input.mode === 'debrief' && isCompletedOwnedRound && problemInRound) {
      integrityLock = false;
    } else {
      integrityLock = true;
      integrityReason =
        'AI assistance is disabled during proctored mock interviews. Submit your round to unlock your AI performance debrief.';
    }
  }

  // 3. Live placement assessment proctoring lock (Rule N2)
  if (!integrityLock && (input.assessmentId || problemOwner === 'placement')) {
    let validDebriefReceipt = false;
    if (input.mode === 'debrief' && input.gradeReceipt) {
      const parsedGrade = readPlacementGrade(input.gradeReceipt);
      const catalogProblem = input.problemId ? findCatalogProblem(input.problemId) : undefined;
      if (
        parsedGrade &&
        parsedGrade.userId === input.catalogUserId &&
        (!input.problemId ||
          (parsedGrade.problemId === input.problemId &&
            (!catalogProblem || parsedGrade.version === catalogProblem.version)))
      ) {
        validDebriefReceipt = true;
      }
    }

    if (!validDebriefReceipt) {
      integrityLock = true;
      integrityReason =
        'AI assistance is disabled during timed placement assessments. Complete and submit your assessment to review explanations.';
    }
  }

  // 4. Server-side Hint Ladder level computation (Section 1.5)
  let submissionCount = 0;
  let failedSubmissionCount = 0;
  let hasSolved = false;
  let minutesOnProblem = 0;
  let isAssisted = false;
  let masteryDiagnosed = false;
  let allowedHintLevel: HintLevel = 1;

  if (!integrityLock && problemId) {
    const submissions = isAuthenticated
      ? db.listSubmissions(userId).filter((s) => s.problemId === problemId)
      : [];
    submissionCount = submissions.length;
    failedSubmissionCount = submissions.filter((s) => s.outcome !== 'accepted').length;

    const progress = isAuthenticated ? db.getUserProgress(userId) : undefined;
    hasSolved =
      Boolean(progress?.solvedIds.includes(problemId)) ||
      submissions.some((s) => s.outcome === 'accepted');

    let session = db.getAiProblemSession(input.catalogUserId, problemId);
    if (!session) {
      session = await db.touchAiProblemSession(input.catalogUserId, problemId);
    }

    const firstSeenMs = Date.parse(session.firstSeenAt);
    if (Number.isFinite(firstSeenMs)) {
      minutesOnProblem = Math.max(0, Math.floor((now - firstSeenMs) / 60_000));
    }

    if (input.confirmAssistedReveal && !hasSolved && (!studio || studio.owner === 'role_specific')) {
      session = await db.unlockAiProblemSolution(input.catalogUserId, problemId);
    }

    const assistedUnlocked = Boolean(session.solutionUnlockedAt);

    if (studio?.owner === 'mastery') {
      masteryDiagnosed = Boolean(session.masteryDiagnosedAt);
      allowedHintLevel = !masteryDiagnosed ? 1
        : hasSolved || failedSubmissionCount >= 2 || minutesOnProblem >= L2_UNLOCK_MINUTES ? 3 : 2;
    } else if (studio?.owner === 'review') {
      const reviewRuns = session.reviewRuns ?? 0;
      allowedHintLevel = reviewRuns >= 2 || minutesOnProblem >= 2 * L2_UNLOCK_MINUTES ? 3
        : reviewRuns >= 1 || minutesOnProblem >= L2_UNLOCK_MINUTES ? 2 : 1;
    } else if (hasSolved) {
      allowedHintLevel = 4;
      isAssisted = false;
    } else if (assistedUnlocked) {
      allowedHintLevel = 4;
      isAssisted = true;
    } else if (failedSubmissionCount >= 2 && (submissionCount >= 1 || minutesOnProblem >= L2_UNLOCK_MINUTES)) {
      allowedHintLevel = 3;
    } else if (submissionCount >= 1 || minutesOnProblem >= L2_UNLOCK_MINUTES) {
      allowedHintLevel = 2;
    } else {
      allowedHintLevel = 1;
    }
  } else if (!integrityLock) {
    // Non-problem modes (editor, concept, site_help, placement_practice)
    allowedHintLevel = 4;
  } else {
    allowedHintLevel = 0;
  }

  const effectiveHintLevel: HintLevel = integrityLock
    ? 0
    : input.requestedHintLevel !== undefined
    ? (Math.max(0, Math.min(input.requestedHintLevel, allowedHintLevel)) as HintLevel)
    : (Math.min(allowedHintLevel, 1) as HintLevel);

  return {
    userId,
    catalogUserId: input.catalogUserId,
    userPlan,
    isAuthenticated,
    isAdmin,
    mode: input.mode,
    problemId,
    problemOwner,
    contestId: input.contestId,
    roundId: input.roundId,
    assessmentId: input.assessmentId,
    integrityLock,
    integrityReason,
    allowedHintLevel,
    requestedHintLevel: input.requestedHintLevel,
    effectiveHintLevel,
    isAssisted,
    masteryDiagnosed: studio?.owner === 'mastery' ? masteryDiagnosed : undefined,
    locale: 'en',
    language: input.language,
    policyVersion: CONSTITUTION_VERSION,
    submissionCount,
    failedSubmissionCount,
    hasSolved,
    minutesOnProblem,
  };
}
