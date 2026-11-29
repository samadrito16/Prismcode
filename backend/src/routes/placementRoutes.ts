import { Router } from 'express';
import { z } from 'zod';
import rawAssessments from '../data/placementCatalog.json' with { type: 'json' };
import { findCatalogProblem, publicQuestion } from '../data/questionCatalog.js';
import { computeAssessmentReport } from '../data/placementScoring.js';
import type { CompanyAssessment, ActiveAssessmentSession, CodingSubmissionResult } from '../types/placement.js';
import { getCatalogUser } from './catalogRoutes.js';
import { readPlacementGrade, signPlacementGrade, signPlacementCompletion } from '../services/placementVerification.js';
import { db } from '../db/database.js';

export { signPlacementGrade, readPlacementGrade };

const assessments = rawAssessments as unknown as CompanyAssessment[];

export function canGradePlacementProblem(userId: string, problemId: string, assessmentId?: string, attemptId?: string) {
  const matching = assessments.filter(assessment => assessment.sections.some(section =>
    section.questions.some(question => question.type === 'coding' && question.problemId === problemId)));
  if (!assessmentId) return !attemptId && matching.every(item => !db.getPlacementAttempt(userId, item.id));
  if (!matching.some(item => item.id === assessmentId)) return false;
  const attempt = db.getPlacementAttempt(userId, assessmentId);
  return attempt?.id === attemptId && !attempt?.submittedAt;
}

function publicAssessment(assessment: CompanyAssessment): CompanyAssessment {
  return {
    ...assessment,
    sections: assessment.sections.map(section => ({
      ...section,
      questions: section.questions.map(question => {
        const explanation = { summary: '', steps: [] };
        if (question.type === 'mcq') return { ...question, explanation, correctOptionId: '' };
        const problem = findCatalogProblem(question.problemId);
        if (!problem || problem.owner !== 'placement') throw new Error('Invalid placement question');
        const { title, description, examples, constraints, starterCode, testCases } = publicQuestion(problem);
        return { ...question, title, description, examples, constraints, starterCode: starterCode ?? {},
          testCases: testCases ?? [], explanation, referenceCode: undefined };
      }),
    })),
  };
}

export const placementRouter = Router();

placementRouter.get('/', (_req, res) => {
  res.json(assessments.map(publicAssessment));
});

placementRouter.post('/:assessmentId/start', async (req, res, next) => {
  try {
    const assessment = assessments.find(item => item.id === req.params.assessmentId);
    if (!assessment) {
      res.status(404).json({ error: { message: 'Placement mock is unavailable.' } });
      return;
    }
    const attempt = await db.startPlacementAttempt(getCatalogUser(req, res), assessment.id, assessment.totalDurationMinutes);
    res.status(201).json(attempt);
  } catch (error) {
    next(error);
  }
});

placementRouter.post('/:assessmentId/grade', async (req, res, next) => {
  try {
    const assessment = assessments.find(item => item.id === req.params.assessmentId);
    if (!assessment) {
      res.status(404).json({ error: { message: 'Placement mock is unavailable.' } });
      return;
    }
    const { answers, receipts, startedAt: localStart, attemptId, autoSubmitted, tabSwitchCount } = z.object({
      answers: z.record(z.string().max(20)),
      receipts: z.record(z.string().max(2048)),
      startedAt: z.number().nonnegative(),
      attemptId: z.string().uuid().optional(),
      autoSubmitted: z.boolean().default(false),
      tabSwitchCount: z.number().int().nonnegative(),
    }).parse(req.body);
    const userId = getCatalogUser(req, res);
    const attempt = db.getPlacementAttempt(userId, assessment.id);
    if (attempt?.id !== attemptId) {
      res.status(409).json({ error: { message: 'This placement attempt was replaced. Return to the hub to resume the current attempt.' } });
      return;
    }
    const startedAt = attempt?.startedAt ?? localStart;
    const codingSubmissions: Record<string, CodingSubmissionResult> = {};
    for (const question of assessment.sections.flatMap(section => section.questions)) {
      if (question.type !== 'coding' || !receipts[question.id]) continue;
      const grade = readPlacementGrade(receipts[question.id]);
      const problem = findCatalogProblem(question.problemId);
      if (!grade || grade.userId !== userId || grade.problemId !== question.problemId || grade.attemptId !== attemptId
        || grade.version !== problem?.version || grade.timestamp < startedAt) {
        res.status(400).json({ error: { message: 'A coding result could not be verified. Run the coding question again.' } });
        return;
      }
      codingSubmissions[question.id] = { ...grade, code: '', language: '' };
    }
    const resultAssessment = { ...assessment, sections: assessment.sections.map(section => ({
      ...section, questions: section.questions.map(question => {
        if (question.type !== 'coding') return question;
        const problem = findCatalogProblem(question.problemId)!;
        return { ...question, ...publicQuestion(problem), type: 'coding' as const,
          starterCode: problem.starterCode ?? {}, testCases: [],
          explanation: { summary: problem.editorial?.summary ?? '', steps: problem.editorial?.approachSteps ?? [] },
        };
      }),
    })) };
    const submittedAt = attemptId ? await db.completePlacementAttempt(userId, assessment.id, attemptId) : Date.now();
    if (submittedAt === undefined) {
      res.status(409).json({ error: { message: 'This placement attempt was replaced during grading.' } });
      return;
    }
    const session: ActiveAssessmentSession = {
      assessmentId: assessment.id, startedAt, submittedAt, answers, codingSubmissions, autoSubmitted,
      currentSectionIndex: 0, currentQuestionIndex: 0, sectionRemainingSeconds: {},
      markedForReview: {}, visitedQuestions: {}, isCompleted: true, tabSwitchCount,
    };
    res.json({
      report: computeAssessmentReport(assessment, session), assessment: resultAssessment,
      completionReceipt: signPlacementCompletion({ userId, assessmentId: assessment.id, attemptId, submittedAt }),
    });
  } catch (error) {
    next(error);
  }
});
