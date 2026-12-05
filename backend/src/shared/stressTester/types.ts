export type ComplexityClass = 'O(1)' | 'O(log N)' | 'O(N)' | 'O(N log N)' | 'O(N²)';
export type ScalePoint = { size: number; runtimeMs: number; operations?: number };
export type ComplexityFit = { complexity: ComplexityClass; rSquared: number; basis: 'operations' | 'runtime'; lowConfidence: boolean };
export type ComplexityProfile = {
  points: ScalePoint[];
  estimate: ComplexityFit | null;
  targetComplexity: string | null;
  casesTested: number;
  elapsedMs: number;
  quota?: DiagnosticQuota;
};
export type DiagnosticQuota = { limit: number; remaining: number; resetAt: string };
export type Counterexample = { input: string; expected: string; actual: string };
export type StressReport = {
  failingCase: Counterexample | null;
  casesTested: number;
  elapsedMs: number;
  shrinkChecks: number;
  quota?: DiagnosticQuota;
};
export type DiagnosticRequest = { problemId: string; language: string; code: string; maxCases?: number; seed?: number };
