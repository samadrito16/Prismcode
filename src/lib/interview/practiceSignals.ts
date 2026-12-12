import type { InterviewPracticeSignal, InterviewPracticeSignalPoint } from '../../types/interview';

export interface PracticeCaption {
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  speechStartedAt?: number;
  speechEndedAt?: number;
  responseLatencyMs?: number;
}

interface AnswerWindow {
  answerNumber: number;
  timestamp: number;
  excerpt: string;
  responseLatencyMs?: number;
  wordsPerMinute: number;
  pauseShare: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

function buildAnswerWindows(captions: PracticeCaption[]): AnswerWindow[] {
  const answers: PracticeCaption[][] = [];
  let current: PracticeCaption[] = [];
  for (const caption of captions) {
    if (caption.role === 'user') {
      if (caption.speechStartedAt !== undefined && caption.speechEndedAt !== undefined) current.push(caption);
      continue;
    }
    if (current.length) answers.push(current);
    current = [];
  }
  if (current.length) answers.push(current);

  return answers.slice(-300).map((parts, index) => {
    const start = Math.min(...parts.map((part) => part.speechStartedAt!));
    const end = Math.max(...parts.map((part) => part.speechEndedAt!));
    const voicedMs = parts.reduce((sum, part) => sum + Math.max(0, part.speechEndedAt! - part.speechStartedAt!), 0);
    const words = parts.reduce((sum, part) => sum + countWords(part.text), 0);
    const answerSpanMs = Math.max(voicedMs, end - start);
    return {
      answerNumber: index + 1,
      timestamp: start,
      excerpt: parts.map((part) => part.text.trim()).filter(Boolean).join(' ').slice(0, 280),
      responseLatencyMs: parts.find((part) => part.responseLatencyMs !== undefined)?.responseLatencyMs,
      wordsPerMinute: voicedMs > 0 ? words * 60_000 / voicedMs : 0,
      pauseShare: answerSpanMs > 0 ? Math.max(0, Math.min(1, 1 - voicedMs / answerSpanMs)) : 0,
    };
  }).filter((answer) => answer.excerpt && answer.wordsPerMinute > 0);
}

function point(answer: AnswerWindow, value: number): InterviewPracticeSignalPoint {
  return {
    answerNumber: answer.answerNumber,
    timestamp: answer.timestamp,
    excerpt: answer.excerpt,
    value: Number(value.toFixed(2)),
  };
}

/** Builds session-relative observations only. It never estimates intent or compares candidates. */
export function computeInterviewPracticeSignals(captions: PracticeCaption[]): InterviewPracticeSignal[] {
  const answers = buildAnswerWindows(captions);
  const signals: InterviewPracticeSignal[] = [];

  const latencyAnswers = answers.filter((answer) => Number.isFinite(answer.responseLatencyMs));
  if (latencyAnswers.length >= 5) {
    const latencies = latencyAnswers.map((answer) => answer.responseLatencyMs!);
    const medianLatencyMs = median(latencies);
    const medianAbsoluteDeviationMs = median(latencies.map((value) => Math.abs(value - medianLatencyMs)));
    const rangeMs = Math.max(...latencies) - Math.min(...latencies);
    if (medianAbsoluteDeviationMs <= 250 && rangeMs <= 1000) {
      signals.push({
        type: 'response_timing_consistency',
        title: 'Response timing was very consistent',
        summary: `Your measured response-start times had a median of ${Math.round(medianLatencyMs)} ms, with a ${Math.round(rangeMs)} ms total range. Similar timing can happen for many reasons; this is a practice observation only.`,
        threshold: 'At least 5 answers; median absolute deviation ≤ 250 ms and total range ≤ 1,000 ms.',
        medianLatencyMs: Number(medianLatencyMs.toFixed(2)),
        medianAbsoluteDeviationMs: Number(medianAbsoluteDeviationMs.toFixed(2)),
        rangeMs: Number(rangeMs.toFixed(2)),
        evidence: latencyAnswers.map((answer) => point(answer, answer.responseLatencyMs!)),
      });
    }
  }

  if (answers.length >= 6) {
    const first = answers.slice(0, 3);
    const last = answers.slice(-3);
    const metrics: Array<{ key: 'words_per_minute' | 'pause_share'; label: string; unit: string; value: (answer: AnswerWindow) => number }> = [
      { key: 'words_per_minute', label: 'Speech rate', unit: 'words/min', value: (answer) => answer.wordsPerMinute },
      { key: 'pause_share', label: 'Pause share', unit: '% of answer window', value: (answer) => answer.pauseShare },
    ];
    for (const metric of metrics) {
      const baseline = median(first.map(metric.value));
      const observed = median(last.map(metric.value));
      if (metric.key === 'pause_share' && baseline < 0.05) continue;
      const changePercent = baseline > 0 ? Math.abs(observed - baseline) / baseline * 100 : 0;
      if (changePercent < 50) continue;
      signals.push({
        type: 'delivery_pace_shift',
        title: `${metric.label} changed across the session`,
        summary: `The median ${metric.label.toLowerCase()} changed from ${metric.key === 'pause_share' ? `${Math.round(baseline * 100)}%` : `${Math.round(baseline)} ${metric.unit}`} in your first three answers to ${metric.key === 'pause_share' ? `${Math.round(observed * 100)}%` : `${Math.round(observed)} ${metric.unit}`} in your last three. This can reflect normal changes in the conversation or how you felt; it is not evidence of misconduct.`,
        threshold: 'At least 6 answers; a 50% or larger change between the first and last three answers.',
        metric: metric.key,
        baseline: Number(baseline.toFixed(3)),
        observed: Number(observed.toFixed(3)),
        changePercent: Number(changePercent.toFixed(1)),
        evidence: [...first, ...last].map((answer) => point(answer, metric.value(answer))),
      });
    }
  }

  return signals;
}
