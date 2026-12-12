import type { StoredInterviewMessage, StoredQuestionEvaluation, TranscriptEvidence } from './mockInterviewApi';

export type RubricDimension = keyof StoredQuestionEvaluation['evaluation']['scores'];

export interface EvidencePassage extends TranscriptEvidence {
  message: StoredInterviewMessage;
  label: string;
}

export function evidenceKey(passage: TranscriptEvidence): string {
  return `${passage.messageId}:${passage.start}:${passage.end}`;
}

export function uniqueEvidence(passages: EvidencePassage[]): EvidencePassage[] {
  const indexed = new Map<string, EvidencePassage>();
  for (const passage of passages) {
    const key = evidenceKey(passage);
    const existing = indexed.get(key);
    if (!existing || (existing.kind === 'answer' && passage.kind === 'quote')) indexed.set(key, passage);
  }
  return [...indexed.values()];
}

export function getEvaluationEvidence(
  evaluation: StoredQuestionEvaluation,
  messages: StoredInterviewMessage[],
  label: string,
  dimension?: RubricDimension,
  legacySpeakerUnknown = false,
): EvidencePassage[] {
  const isAnswer = (message: StoredInterviewMessage) =>
    message.role === 'candidate' && message.content !== '[Skipped question]';
  const answers = messages.filter((message) => message.questionIndex === evaluation.questionIndex && isAnswer(message));
  if (evaluation.evaluation.scoreEvidence) {
    const evidence = evaluation.evaluation.scoreEvidence;
    const cited = dimension ? evidence[dimension] : Object.values(evidence).flat();
    return uniqueEvidence((cited ?? []).flatMap((span) => {
      const message = answers.find((answer) => answer.id === span.messageId);
      if (!message || !Number.isInteger(span.start) || !Number.isInteger(span.end)
        || span.start < 0 || span.end <= span.start || span.end > message.content.length) return [];
      return [{ ...span, message, label }];
    }));
  }

  // Older reports contain general quotes only. Link a quote only if the original text occurs once.
  const sources = legacySpeakerUnknown ? messages : answers;
  const legacyLabel = `${label} · saved answer evidence`;
  const quotes = evaluation.evaluation.evidence_quotes.flatMap((value): EvidencePassage[] => {
    const quote = value.trim();
    if (!quote) return [];
    let match: EvidencePassage | undefined;
    for (const message of sources) {
      const start = message.content.indexOf(quote);
      if (start < 0) continue;
      if (match || message.content.indexOf(quote, start + 1) !== -1) return [];
      match = { message, messageId: message.id, start, end: start + quote.length, kind: 'quote', label: legacyLabel };
    }
    return match ? [match] : [];
  });
  if (quotes.length || legacySpeakerUnknown) return uniqueEvidence(quotes);
  return answers.map((message) => ({
    message, messageId: message.id, start: 0, end: message.content.length, kind: 'answer', label,
  }));
}
