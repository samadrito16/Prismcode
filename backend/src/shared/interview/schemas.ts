import { z } from 'zod';
import { edgeKinds, nodeKinds } from './types.js';

const id = z.string().max(80).regex(/^[a-zA-Z0-9_-]+$/);
const capacityNumber = z.number().finite().min(0).max(1_000_000_000_000);
export const capacitySchema = z.object({
  dailyUsers: capacityNumber, readsPerUser: capacityNumber, writesPerUser: capacityNumber,
  payloadBytes: capacityNumber, peakMultiplier: z.number().finite().min(1).max(100),
}).strict();

export const canvasSchema = z.object({
  nodes: z.array(z.object({
    id, kind: z.enum(nodeKinds), label: z.string().max(80), x: z.number().finite().min(0).max(4000),
    y: z.number().finite().min(0).max(3000), sla: z.string().max(70), rps: z.string().max(70),
  }).strict()).max(36),
  edges: z.array(z.object({ id, from: id, to: id, kind: z.enum(edgeKinds) }).strict()).max(72),
  capacity: capacitySchema,
}).strict().superRefine(({ nodes, edges }, ctx) => {
  const nodeIds = new Set(nodes.map(node => node.id));
  if (nodeIds.size !== nodes.length || new Set(edges.map(edge => edge.id)).size !== edges.length) {
    ctx.addIssue({ code: 'custom', message: 'Node and connection IDs must be unique.' });
  }
  if (edges.some(edge => edge.from === edge.to || !nodeIds.has(edge.from) || !nodeIds.has(edge.to))) {
    ctx.addIssue({ code: 'custom', message: 'Connections must link two different existing nodes.' });
  }
});
export const codingWorkSchema = z.object({
  language: z.enum(['javascript', 'typescript', 'python']),
  code: z.string().max(32_768),
}).strict();

const feedback = z.object({ score: z.number().int().min(1).max(5), evidence: z.string().trim().min(1).max(380),
  improvement: z.string().trim().min(1).max(300) }).strict();
export const rubricSchema = z.object({
  exploration: feedback, architecture: feedback, precision: feedback, reliability: feedback, communication: feedback,
}).strict();
