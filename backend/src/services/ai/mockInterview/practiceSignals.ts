import { z } from 'zod';

const point = z.object({
  answerNumber: z.number().int().min(1).max(300),
  timestamp: z.number().finite().nonnegative(),
  excerpt: z.string().trim().max(280),
  value: z.number().finite().min(0).max(1_000_000),
}).strict();

const common = {
  title: z.string().trim().min(1).max(100),
  summary: z.string().trim().min(1).max(600),
  threshold: z.string().trim().min(1).max(240),
};

export const InterviewPracticeSignalSchema = z.discriminatedUnion('type', [
  z.object({
    ...common,
    type: z.literal('response_timing_consistency'),
    medianLatencyMs: z.number().finite().min(0).max(600_000),
    medianAbsoluteDeviationMs: z.number().finite().min(0).max(600_000),
    rangeMs: z.number().finite().min(0).max(600_000),
    evidence: z.array(point).min(5).max(300),
  }).strict(),
  z.object({
    ...common,
    type: z.literal('delivery_pace_shift'),
    metric: z.enum(['words_per_minute', 'pause_share']),
    baseline: z.number().finite().min(0).max(1_000_000),
    observed: z.number().finite().min(0).max(1_000_000),
    changePercent: z.number().finite().min(50).max(100_000),
    evidence: z.array(point).min(6).max(6),
  }).strict(),
]);

export type InterviewPracticeSignal = z.infer<typeof InterviewPracticeSignalSchema>;
