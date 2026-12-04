import { ReviewTestSuite } from '../../types/review';
import { JS_REVIEW_SUITES } from './jsSuites';
import { PYTHON_REVIEW_SUITES } from './pythonSuites';
import { INTERVIEW_REVIEW_SUITES } from './interviewSuites';

export const REVIEW_TEST_SUITES: Record<string, ReviewTestSuite> = {
  ...JS_REVIEW_SUITES,
  ...PYTHON_REVIEW_SUITES,
  ...INTERVIEW_REVIEW_SUITES,
};

export function getReviewTestSuite(scenarioId: string): ReviewTestSuite | undefined {
  return REVIEW_TEST_SUITES[scenarioId];
}
