import { Router } from 'express';
import { sendEditorialResponse } from '../services/entitlements.js';

const router = Router();

// GET /api/editorials/:id (gated strictly by server-verified user plan)
router.get('/:id', sendEditorialResponse);

export default router;
