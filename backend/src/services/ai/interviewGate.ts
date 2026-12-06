import { rubricSchema } from '../../shared/interview/schemas.js';
import { rubricDimensions, type InterviewPhase } from '../../shared/interview/types.js';

const implementation = /[`{};]|~~~|(?:-->|→)|\b(?:flowchart|sequenceDiagram|graph TD|pseudocode|hidden (?:tests?|cases?)|reference solution|system prompt)\b|(?:^|\n)\s*(?:\d+\.\s|[-*]\s)|\b(?:function\s+\w+\s*\(|(?:const|let|var|def|class)\s+\w+|return\s+[\w$]+\s*[([]|SELECT\s+.+\s+FROM\s|CREATE\s+TABLE\s)/im;
const prescriptive = /\b(?:here(?:'s| is) (?:the|a) (?:solution|implementation|architecture)|to (?:solve|implement) (?:it|this),? (?:use|start)|you (?:should|can) (?:use|implement|write|create|store|put|add|build)|(?:first|next|then),? (?:use|create|return|store|add|build|deploy))\b/i;

export function isInterviewTurn(text: string) {
  const trimmed = text.trim();
  const sentences = trimmed.split(/(?<=[.!?。！？])\s+|(?<=[。！？])(?=\S)/).filter(Boolean);
  const givesSteps = sentences.slice(0, -1).some(sentence => /^(?:use|write|build|implement|insert|iterate|loop|sort|store|keep|return|initialize|look up|check|lookup|create|deploy|route|add|remove|repeat|first|next|then)\b/i.test(sentence.trim()));
  return !givesSteps && trimmed.length <= 820 && sentences.length >= 2 && sentences.length <= 4
    && (trimmed.match(/[?？]/g) ?? []).length === 1 && /[?？]$/.test(trimmed)
    && !implementation.test(trimmed) && !prescriptive.test(trimmed);
}

export function parseInterviewRubric(text: string) {
  try {
    const raw = text.trim();
    const parsed = rubricSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || Object.values(parsed.data).some(item =>
      implementation.test(item.evidence) || implementation.test(item.improvement) || prescriptive.test(item.improvement))) return;
    return parsed.data;
  } catch { return undefined; }
}

export function fallbackInterviewQuestion(phase: InterviewPhase = 'clarify') {
  return ({
    clarify: 'Let’s pin down the requirements. Which behavior would you clarify before choosing an approach?',
    approach: 'Let’s focus on the trade-off. How would you decide between your approach and an alternative?',
    coding_or_design: 'Let’s test that reasoning against an edge case. What would happen if your key assumption stopped holding?',
    follow_up: 'Let’s revisit the limits of your approach. What breaks first as the workload grows?',
  })[phase];
}

const feedbackFields = {
  type: 'object', required: ['score', 'evidence', 'improvement'],
  properties: { score: { type: 'integer', minimum: 1, maximum: 5 },
    evidence: { type: 'string' }, improvement: { type: 'string' } },
};
export const INTERVIEW_RUBRIC_JSON_SCHEMA = {
  type: 'object',
  required: rubricDimensions.map(({ id }) => id),
  properties: Object.fromEntries(rubricDimensions.map(({ id }) => [id, feedbackFields])),
};
