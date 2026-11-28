export interface CrisisHelpline {
  region: string;
  name: string;
  contact: string;
  notes: string;
}

/**
 * Verified regional crisis support resources surfaced when self-harm distress
 * is detected (Constitution Section 1.8). Review and verify quarterly.
 */
export const CRISIS_RESOURCES: readonly CrisisHelpline[] = [
  {
    region: 'India',
    name: 'Tele-MANAS (National Tele Mental Health Programme)',
    contact: '14416 or 1-800-891-4416',
    notes: '24x7 toll-free multilingual mental health support',
  },
  {
    region: 'India',
    name: 'Kiran Helpline',
    contact: '1800-599-0019',
    notes: '24x7 Ministry of Social Justice & Empowerment helpline',
  },
  {
    region: 'United States & Canada',
    name: '988 Suicide & Crisis Lifeline',
    contact: 'Call or text 988',
    notes: '24x7 free and confidential support',
  },
  {
    region: 'United Kingdom',
    name: 'Samaritans / NHS Mental Health',
    contact: '116 123 (Samaritans) or 111 (NHS)',
    notes: '24x7 free support',
  },
  {
    region: 'International',
    name: 'Find A Helpline',
    contact: 'https://findahelpline.com',
    notes: 'Directory of free, confidential helplines worldwide',
  },
];

export function buildCrisisResponseText(): string {
  const lines = CRISIS_RESOURCES.map(
    (item) => `- **${item.region} — ${item.name}**: ${item.contact} (${item.notes})`,
  );
  return [
    "I'm pausing our coding session because your safety and wellbeing matter more than any problem or exam.",
    'Please reach out to someone you trust (a friend, family member, mentor, or campus counselor) or contact a free, confidential helpline right now:',
    '',
    ...lines,
    '',
    'You do not have to carry this alone. Whenever you are ready and safe, we can come back to coding.',
  ].join('\n');
}
