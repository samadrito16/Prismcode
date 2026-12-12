import type { InterviewFormat, InterviewSpeaker, StoredInterviewSession } from './mockInterviewApi';

export const INTERVIEW_FORMATS = {
  one_on_one: { label: 'One-on-one', detail: 'Practice a focused conversation with one interviewer.' },
  panel: { label: 'Panel interview', detail: 'Take questions from two or three interviewers with different perspectives.' },
  stress: { label: 'Stress interview', detail: 'Practice responding to firm follow-ups, challenged assumptions, and changing constraints.' },
  group_discussion: { label: 'Group discussion', detail: 'Work through a decision with a facilitator and two AI participants.' },
  hr: { label: 'HR screen', detail: 'Talk with a recruiter about motivation, experience, and role expectations.' },
} satisfies Record<InterviewFormat, { label: string; detail: string }>;

export function getInterviewFormat(session: StoredInterviewSession): InterviewFormat {
  return session.format ?? (session.interviewType === 'hr' ? 'hr' : 'one_on_one');
}

export function splitSpeakerContributions(text: string, speakers: InterviewSpeaker[]) {
  const roster = new Map(speakers.map((speaker) => [speaker.name.toLowerCase(), speaker]));
  const cues = [...text.matchAll(/\b(\p{L}+)\s+speaking\b\s*[.!,;:—-]?\s*/giu)]
    .filter((match) => roster.has(match[1].toLowerCase()));
  const contributions: Array<{ speaker?: InterviewSpeaker; text: string }> = [];
  const opening = text.slice(0, cues[0]?.index ?? text.length).trim();
  if (opening) contributions.push({ text: opening });
  for (const [index, cue] of cues.entries()) {
    const content = text.slice(cue.index! + cue[0].length, cues[index + 1]?.index ?? text.length).trim();
    contributions.push({ speaker: roster.get(cue[1].toLowerCase()), text: content });
  }
  return contributions;
}
