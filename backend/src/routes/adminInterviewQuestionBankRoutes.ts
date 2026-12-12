import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { defaultMockInterviewStore } from '../services/ai/mockInterview/store.js';
import { questionFields, redactSuggestion, safeQuestionText } from '../services/ai/mockInterview/questionBank.js';

export function createAdminInterviewQuestionBankRouter(store = defaultMockInterviewStore) {
  const router = Router();
  router.use(requireRole('admin'));

  router.get('/', async (_req, res, next) => {
    try {
      const [suggestions, published] = await Promise.all([
        store.listQuestionSuggestions(), store.listPublishedQuestions(true),
      ]);
      res.json({ suggestions, published });
    } catch (error) { next(error); }
  });

  router.post('/suggestions/:id/approve', async (req, res, next) => {
    try {
      const { level, focus, identityReviewed, ...question } = questionFields.extend({
        identityReviewed: z.literal(true),
      }).parse(req.body);
      const text = [question.question, question.objective, question.clarifyProbe, question.deepenProbe, ...question.strongSignals];
      if ((focus === 'hr' || focus === 'behavioral') && question.phase === 'technical_depth') {
        throw new AppError('Choose a nontechnical phase for an HR or behavioral question.', 400, 'INVALID_QUESTION_PHASE');
      }
      if (!identityReviewed || text.some(value => !safeQuestionText(value) || redactSuggestion(value) !== value)) {
        throw new AppError('Remove identifying details and instructions before publishing.', 400, 'INVALID_BANK_QUESTION');
      }
      const result = await store.approveQuestionSuggestion(req.params.id, {
        ...question, levels: [level], focuses: [focus],
      });
      if (result === 'missing') throw new AppError('Pending suggestion not found.', 404, 'SUGGESTION_NOT_FOUND');
      if (result === 'duplicate') throw new AppError('That question already exists in the bank.', 409, 'QUESTION_EXISTS');
      res.json({ approved: true });
    } catch (error) { next(error); }
  });

  router.delete('/suggestions/:id', async (req, res, next) => {
    try {
      if (!await store.removeQuestionSuggestion(req.params.id)) {
        throw new AppError('Pending suggestion not found.', 404, 'SUGGESTION_NOT_FOUND');
      }
      res.json({ rejected: true });
    } catch (error) { next(error); }
  });

  router.post('/questions/:id/archive', async (req, res, next) => {
    try {
      if (!await store.archiveQuestion(req.params.id)) {
        throw new AppError('Published question not found.', 404, 'QUESTION_NOT_FOUND');
      }
      res.json({ archived: true });
    } catch (error) { next(error); }
  });
  return router;
}
