import type { Problem } from '../types';

export type InterviewPresetId = 'faang_standard' | 'senior_technical' | 'bar_raiser';
export type InterviewerPersonaId = 'standard' | 'skeptical_staff_engineer' | 'rushed_hiring_manager' | 'poker_face';

export type InterviewVerdict = 'STRONG HIRE' | 'HIRE' | 'LEAN HIRE' | 'NO HIRE';

export interface InterviewTranscriptEntry {
  role: 'candidate' | 'interviewer';
  text: string;
  timestamp: number;
}

export interface InterviewReasoningDebrief {
  summary: string;
  strengths: string[];
  nextSteps: string[];
  evidence?: Array<{
    quote: string;
    timestamp: number;
    relatesTo: 'strength' | 'next_step';
  }>;
}

export interface InterviewPracticeSignalPoint {
  answerNumber: number;
  timestamp: number;
  excerpt: string;
  value: number;
}

export type InterviewPracticeSignal =
  | {
      type: 'response_timing_consistency';
      title: string;
      summary: string;
      threshold: string;
      medianLatencyMs: number;
      medianAbsoluteDeviationMs: number;
      rangeMs: number;
      evidence: InterviewPracticeSignalPoint[];
    }
  | {
      type: 'delivery_pace_shift';
      title: string;
      summary: string;
      threshold: string;
      metric: 'words_per_minute' | 'pause_share';
      baseline: number;
      observed: number;
      changePercent: number;
      evidence: InterviewPracticeSignalPoint[];
    };

export interface InterviewFocusEvent {
  type: 'tab_switch' | 'fullscreen_exit';
  timestamp: number;
}

export interface InterviewPreset {
  id: InterviewPresetId;
  title: string;
  subtitle: string;
  durationMinutes: number;
  problem1Difficulty: 'Medium';
  problem2Difficulty: 'Medium' | 'Hard';
  description: string;
}

export interface InterviewProblemState {
  problemId: string;
  language: string;
  code: string;
  latestSubmission?: { code: string; language: string; passedCount: number; totalCount: number };
  drafts?: Record<string, string>;
  isSolved: boolean;
  passedCount: number;
  totalCount: number;
  runtimeMs?: number;
  memoryMb?: number;
  attemptsCount: number;
  timeSpentSeconds: number;
}

export interface ActiveInterviewRound {
  id: string;
  presetId: InterviewPresetId;
  personaId?: InterviewerPersonaId;
  practiceSignalsEnabled?: boolean;
  title: string;
  patternTheme: string;
  durationMinutes: number;
  startedAt: number;
  hasStarted?: boolean;
  problem1: Problem;
  problem2: Problem;
  currentProblemIndex: 0 | 1;
  problem1State: InterviewProblemState;
  problem2State: InterviewProblemState;
  remainingSeconds: number;
  tabSwitches: number;
  focusLossSeconds: number;
  fullscreenExits: number;
  focusEvents?: InterviewFocusEvent[];
  isCompleted: boolean;
  submittedAt?: number;
  autoSubmitReason?: string;
}

export interface InterviewScorecard {
  roundId: string;
  title: string;
  verdict: InterviewVerdict;
  overallScore: number; // 0 - 100
  percentile?: number;  // Only defined when real cohort data exists
  durationMinutes: number;
  totalTimeSpentSeconds: number;
  timeAllocation: {
    problem1Minutes: number;
    problem2Minutes: number;
    idealProblem1Minutes: number;
    idealProblem2Minutes: number;
    pacingRating: 'Optimal Pacing' | 'Problem 1 Delayed' | 'Problem 2 Starved' | 'Balanced';
  };
  correctness: {
    problem1Passed: number;
    problem1Total: number;
    problem2Passed: number;
    problem2Total: number;
    totalPassedRatio: number;
  };
  efficiency: {
    problem1RuntimeMs?: number;
    problem2RuntimeMs?: number;
    runtimePercentile?: number;
    memoryPercentile?: number;
    efficiencyVerdict: string;
  };
  integrity: {
    tabSwitches: number;
    fullscreenExits: number;
    rating: string;
    events?: InterviewFocusEvent[];
  };
  recommendations: string[];
  completedAt: number;
  autoSubmitReason?: string;
  reasoningDebrief?: InterviewReasoningDebrief;
  reasoningTranscript?: InterviewTranscriptEntry[];
  practiceSignalsEnabled?: boolean;
  practiceSignals?: InterviewPracticeSignal[];
}
