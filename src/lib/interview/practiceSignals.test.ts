import { describe, expect, it } from 'vitest';
import { computeInterviewPracticeSignals, type PracticeCaption } from './practiceSignals';

function interview(answers: Array<{ start: number; duration: number; latency: number; words: number }>): PracticeCaption[] {
  return answers.flatMap((answer, index) => [
    {
      role: 'user' as const,
      text: Array.from({ length: answer.words }, (_, word) => `word${word}`).join(' '),
      timestamp: answer.start,
      speechStartedAt: answer.start,
      speechEndedAt: answer.start + answer.duration,
      responseLatencyMs: answer.latency,
    },
    { role: 'assistant' as const, text: `Question ${index + 2}`, timestamp: answer.start + answer.duration + 500 },
  ]);
}

describe('computeInterviewPracticeSignals', () => {
  it('reports uniform response timing only with enough measured answers', () => {
    const signals = computeInterviewPracticeSignals(interview([
      { start: 1_000, duration: 12_000, latency: 500, words: 20 },
      { start: 20_000, duration: 12_000, latency: 600, words: 20 },
      { start: 40_000, duration: 12_000, latency: 450, words: 20 },
      { start: 60_000, duration: 12_000, latency: 700, words: 20 },
      { start: 80_000, duration: 12_000, latency: 550, words: 20 },
    ]));
    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      type: 'response_timing_consistency',
      medianLatencyMs: 550,
      rangeMs: 250,
      evidence: expect.arrayContaining([expect.objectContaining({ answerNumber: 1, value: 500 })]),
    });
  });

  it('flags a sustained within-session speech-rate shift with per-answer evidence', () => {
    const signals = computeInterviewPracticeSignals(interview([
      { start: 1_000, duration: 12_000, latency: 500, words: 20 },
      { start: 20_000, duration: 12_000, latency: 3_000, words: 20 },
      { start: 40_000, duration: 12_000, latency: 700, words: 20 },
      { start: 60_000, duration: 6_000, latency: 1_700, words: 20 },
      { start: 80_000, duration: 6_000, latency: 2_100, words: 20 },
      { start: 100_000, duration: 6_000, latency: 1_900, words: 20 },
    ]));
    const shift = signals.find((signal) => signal.type === 'delivery_pace_shift' && signal.metric === 'words_per_minute');
    expect(shift).toMatchObject({
      type: 'delivery_pace_shift',
      baseline: 100,
      observed: 200,
      changePercent: 100,
      evidence: expect.arrayContaining([expect.objectContaining({ answerNumber: 6 })]),
    });
  });

  it('does not flag patterns when sample thresholds or change thresholds are not met', () => {
    const tooFew = interview([
      { start: 1_000, duration: 12_000, latency: 500, words: 20 },
      { start: 20_000, duration: 12_000, latency: 500, words: 20 },
      { start: 40_000, duration: 12_000, latency: 500, words: 20 },
      { start: 60_000, duration: 12_000, latency: 500, words: 20 },
    ]);
    expect(computeInterviewPracticeSignals(tooFew)).toEqual([]);
  });
});
