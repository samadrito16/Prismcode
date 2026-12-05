import type { ComplexityClass, ComplexityFit, ScalePoint } from './types.js';

const models: [ComplexityClass, (n: number) => number][] = [
  ['O(log N)', n => Math.log2(n + 1)],
  ['O(N)', n => n],
  ['O(N log N)', n => n * Math.log2(n + 1)],
  ['O(N²)', n => n ** 2],
];

export function estimateComplexity(points: ScalePoint[]): ComplexityFit | null {
  const sorted = [...new Map(points.filter(point => point.size > 0 && Number.isFinite(point.runtimeMs)
    && point.runtimeMs >= 0).map(point => [point.size, point])).values()].sort((a, b) => a.size - b.size);
  if (sorted.length < 3 || sorted[sorted.length - 1].size / sorted[0].size < 2) return null;
  const operations = sorted.map(point => point.operations);
  const completeCounts = operations.every((count): count is number => typeof count === 'number' && Number.isFinite(count) && count > 0);
  // Built-ins such as Array.sort can do substantial work in a single traced instruction.
  const basis = completeCounts && Math.max(...operations) / Math.min(...operations) > 1.12 ? 'operations' : 'runtime';
  if (basis === 'runtime' && sorted.every(point => point.runtimeMs <= 0)) return null;
  const values = sorted.map(point => Math.log(Math.max(basis === 'operations' ? point.operations! : point.runtimeMs, Number.EPSILON)));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const spread = Math.max(...values) - Math.min(...values);
  if (spread < (basis === 'operations' ? 0.12 : 0.35)) {
    return { complexity: 'O(1)', rSquared: 1, basis, lowConfidence: basis === 'runtime' };
  }
  const total = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  const candidates = models.map(([complexity, model]) => {
    const pattern = sorted.map(point => Math.log(model(point.size)));
    const offset = pattern.reduce((sum, value, i) => sum + values[i] - value, 0) / pattern.length;
    const residual = pattern.reduce((sum, value, i) => sum + (values[i] - value - offset) ** 2, 0);
    return { complexity, rSquared: 1 - residual / total };
  }).sort((a, b) => b.rSquared - a.rSquared);
  const best = candidates[0];
  return { ...best, rSquared: Math.max(0, best.rSquared), basis,
    lowConfidence: best.rSquared < 0.85 || best.rSquared - candidates[1].rSquared < 0.02 || sorted.length < 4 };
}
