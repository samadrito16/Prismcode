import type { InterviewerPersonaId } from '../../types/interview';

export const INTERVIEWER_PERSONAS: Array<{
  id: InterviewerPersonaId;
  label: string;
  description: string;
}> = [
  { id: 'standard', label: 'Standard', description: 'A professional, supportive interviewer.' },
  { id: 'skeptical_staff_engineer', label: 'Skeptical Staff Engineer', description: 'Challenges your decisions and asks about tradeoffs without giving hints.' },
  { id: 'rushed_hiring_manager', label: 'Rushed Hiring Manager', description: 'Keeps the conversation moving toward the bottom line, impact, and evidence.' },
  { id: 'poker_face', label: 'Poker-Face Interviewer', description: 'Uses a calm tone and minimal positive reinforcement.' },
];

export function getInterviewerPersonaLabel(personaId?: InterviewerPersonaId): string {
  return INTERVIEWER_PERSONAS.find((persona) => persona.id === (personaId ?? 'standard'))?.label ?? 'Standard';
}
