import type { Request, Response } from 'express';
import { getProblemEditorial } from '../data/editorials.js';
import type { PublicUser, UserPlan } from '../types/index.js';

/**
 * Resolves a user's effective billing plan strictly from server-authenticated
 * session/user state. Never trust client-supplied headers or query parameters.
 */
export function resolveEffectiveUserPlan(user?: PublicUser | null): UserPlan {
  if (!user) return 'free';
  if (user.role === 'admin') return 'premium';
  if (user.plan === 'pro' || user.plan === 'premium') return user.plan;
  return 'free';
}

export function hasPaidEditorialAccess(user?: PublicUser | null): boolean {
  const plan = resolveEffectiveUserPlan(user);
  return plan === 'pro' || plan === 'premium';
}

/**
 * Shared editorial response handler used by both /api/problems/:id/editorial
 * and /api/editorials/:id so gating logic cannot drift.
 */
export function sendEditorialResponse(req: Request, res: Response): void {
  const problemId = req.params.id;
  const editorial = getProblemEditorial(problemId);

  if (!editorial) {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Editorial for problem '${problemId}' not found.`,
      },
    });
    return;
  }

  // Free sample problem ('two-sum') is accessible on all tiers for demonstration.
  if (problemId === 'two-sum') {
    res.json(editorial);
    return;
  }

  if (!hasPaidEditorialAccess(req.user)) {
    res.status(403).json({
      error: {
        code: 'UPGRADE_REQUIRED',
        message:
          'Editorial solutions are exclusive to Pro and Premium subscribers. Upgrade your plan to unlock complete editorial walkthroughs and reference implementations.',
      },
      upgradeRequired: true,
      locked: true,
    });
    return;
  }

  res.json(editorial);
}
