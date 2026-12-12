import { z } from 'zod';

export const interviewerPersonaSchema = z.enum([
  'standard',
  'skeptical_staff_engineer',
  'rushed_hiring_manager',
  'poker_face',
]);

export type InterviewerPersonaId = z.infer<typeof interviewerPersonaSchema>;

export function buildInterviewerPersonaInstructions(personaId: InterviewerPersonaId = 'standard'): string {
  const instructions: Record<InterviewerPersonaId, string> = {
    standard: '',
    skeptical_staff_engineer: 'Use the Skeptical Staff Engineer style. Probe each distinct technical or design choice the candidate explains by asking why they chose it and what tradeoffs or alternatives they considered. Do not name an alternative, suggest a solution, nitpick syntax, or give hints. Be firm, curious, and respectful.',
    rushed_hiring_manager: 'Use the Rushed Hiring Manager style. Keep the pace brisk. At the first natural pause in each answer, ask one brief question for the bottom line, impact, and available evidence or metrics. In coding interviews, keep this tied to the result, complexity, or run outcome. Never speak over the candidate or ask them to invent metrics.',
    poker_face: 'Use the Poker-Face Interviewer style. Keep a calm, neutral tone with minimal positive reinforcement. Be clear and respectful; do not use silence, ambiguity, sarcasm, or hostility to pressure the candidate.',
  };
  return instructions[personaId];
}

export const LIVE_TURN_TAKING_INSTRUCTIONS = [
  'If the candidate starts speaking while you are speaking, stop promptly, yield the floor, and respond to what they actually said.',
  'If one continuous candidate answer exceeds 90 seconds, wait for the next natural pause, then gently ask for the main point and return to the current question. Redirect at most once for that answer.',
  'If an answer is clearly unrelated to the current question or problem, gently steer back at the next natural pause. Make at most one off-topic redirect per answer. Do not treat a relevant tangent, clarification request, or thinking pause as off-topic.',
].join(' ');
