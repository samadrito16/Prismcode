import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';

export const placementReceiptSchema = z.object({
  userId: z.string(),
  problemId: z.string(),
  attemptId: z.string().uuid().optional(),
  version: z.number(),
  passedCases: z.number().int().nonnegative(),
  totalCases: z.number().int().positive(),
  verdict: z.enum(['Accepted', 'Wrong Answer', 'Runtime Error', 'Compilation Error', 'Time Limit Exceeded']),
  timestamp: z.number(),
});

export type PlacementGrade = z.infer<typeof placementReceiptSchema>;

const receiptSignature = (payload: string, purpose: string) =>
  crypto.createHmac('sha256', config.sessionSecret).update(purpose + ':' + payload).digest('hex');

export function signPlacementGrade(grade: PlacementGrade): string {
  return signReceipt(grade, 'placement-grade');
}

function signReceipt(data: unknown, purpose: string): string {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${payload}.${receiptSignature(payload, purpose)}`;
}

function readReceipt<T>(receipt: string, purpose: string, schema: z.ZodType<T>): T | undefined {
  const [payload, signature, extra] = receipt.split('.');
  if (!payload || !signature || extra || !/^[0-9a-f]{64}$/.test(signature)) return undefined;
  const expected = receiptSignature(payload, purpose);
  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    return undefined;
  }
  try {
    return schema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
  } catch {
    return undefined;
  }
}

export function readPlacementGrade(receipt: string): PlacementGrade | undefined {
  return readReceipt(receipt, 'placement-grade', placementReceiptSchema);
}

const completionSchema = z.object({
  userId: z.string(), assessmentId: z.string(), attemptId: z.string().uuid().optional(), submittedAt: z.number(),
});
type PlacementCompletion = z.infer<typeof completionSchema>;

export function signPlacementCompletion(completion: PlacementCompletion) {
  return signReceipt(completion, 'placement-completion');
}

export function readPlacementCompletion(receipt: string) {
  return readReceipt(receipt, 'placement-completion', completionSchema);
}
