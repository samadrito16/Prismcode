export const interviewPhases = ['clarify', 'approach', 'coding_or_design', 'follow_up'] as const;
export type InterviewPhase = typeof interviewPhases[number];

export const rubricDimensions = [
  { id: 'exploration', label: 'Problem Exploration' },
  { id: 'architecture', label: 'Trade-offs & Architecture' },
  { id: 'precision', label: 'Code/Schema Precision' },
  { id: 'reliability', label: 'Scale & Reliability' },
  { id: 'communication', label: 'Communication' },
] as const;
export type RubricDimension = typeof rubricDimensions[number]['id'];

export const nodeKinds = ['Client', 'API Gateway', 'Load Balancer', 'Service', 'Cache (Redis)', 'SQL DB',
  'NoSQL/KV', 'Queue/Kafka', 'CDN', 'Object Store'] as const;
export const edgeKinds = ['HTTP', 'gRPC', 'Async Event', 'Read/Write'] as const;

export type CapacityInputs = {
  dailyUsers: number; readsPerUser: number; writesPerUser: number; payloadBytes: number; peakMultiplier: number;
};

export type SystemDesignCanvasState = {
  nodes: { id: string; kind: typeof nodeKinds[number]; label: string; x: number; y: number; sla: string; rps: string }[];
  edges: { id: string; from: string; to: string; kind: typeof edgeKinds[number] }[];
  capacity: CapacityInputs;
};
export type CodingWork = { language: 'javascript' | 'typescript' | 'python'; code: string };
export type StaffRubric = Record<RubricDimension, { score: number; evidence: string; improvement: string }>;

export function calculateCapacity(input: CapacityInputs) {
  const reads = input.dailyUsers * input.readsPerUser;
  const writes = input.dailyUsers * input.writesPerUser;
  return {
    readQps: reads / 86400, writeQps: writes / 86400,
    peakReadQps: reads * input.peakMultiplier / 86400, peakWriteQps: writes * input.peakMultiplier / 86400,
    storageBytesPerYear: writes * input.payloadBytes * 365,
    peakBandwidthBitsPerSecond: (reads + writes) * input.payloadBytes * 8 * input.peakMultiplier / 86400,
  };
}

export type TranscriptMessage = { role: 'learner' | 'interviewer'; text: string; timestamp: string; phase: InterviewPhase };
export type InteractiveKind = 'coding_interactive' | 'system_design';
export type InterviewSummary = {
  id: string; kind: InteractiveKind; presetId: string; status: 'active' | 'completed'; problemId: string | null;
  startedAt: string; completedAt: string | null;
};
export type InteractiveSession = InterviewSummary & {
  transcript: TranscriptMessage[];
  canvasState: SystemDesignCanvasState | null;
  codingWork: CodingWork | null;
  rubricReport: StaffRubric | null;
};
export type DesignPrompt = { id: string; title: string; brief: string; targets: string[]; checkpoints: string[]; capacity: CapacityInputs };
export type CodingPrompt = {
  id: string; title: string; description: string; difficulty: string; constraints: string[];
  examples: { input: string; output: string }[]; starterCode: Partial<Record<CodingWork['language'], string>>;
};
export type InterviewOptions = { design: DesignPrompt[]; coding: Pick<CodingPrompt, 'id' | 'title' | 'difficulty'>[]; liveEnabled: boolean };
export type SessionDetail = {
  session: InteractiveSession; design?: DesignPrompt; coding?: CodingPrompt; phase: InterviewPhase; maxTurns: number;
};
export const INTERACTIVE_CODING_PRESET = 'interactive-coding';
