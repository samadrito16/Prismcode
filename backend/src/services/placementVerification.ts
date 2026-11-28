import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';

export const placementReceiptSchema = z.object({
  userId: z.string(),
  problemId: z.string(),
  version: z.number(),
  passedCases: z.number().int().nonnegative(),
  totalCases: z.number().int().positive(),
  verdict: z.enum(['Accepted', 'Wrong Answer', 'Runtime Error', 'Compilation Error', 'Time Limit Exceeded']),
  timestamp: z.number(),
});

export type PlacementGrade = z.infer<typeof placementReceiptSchema>;

const receiptSignature = (payload: string) =>
  crypto.createHmac('sha256', config.sessionSecret).update('placement-grade:' + payload).digest('hex');

export function signPlacementGrade(grade: PlacementGrade): string {
  const payload = Buffer.from(JSON.stringify(grade)).toString('base64url');
  return `${payload}.${receiptSignature(payload)}`;
}

export function readPlacementGrade(receipt: string): PlacementGrade | undefined {
  const [payload, signature, extra] = receipt.split('.');
  if (!payload || !signature || extra || !/^[0-9a-f]{64}$/.test(signature)) return undefined;
  const expected = receiptSignature(payload);
  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    return undefined;
  }
  try {
    return placementReceiptSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
  } catch {
    return undefined;
  }
}
