import { z } from 'zod';
import { maskSecretsAndPii } from '../gates.js';
import type { InterviewLevel, InterviewType } from './prompts.js';
import type { InterviewFormat } from './formats.js';

export const roles = ['frontend', 'backend', 'fullstack', 'general'] as const;
export const levels = ['intern', 'junior', 'mid', 'senior', 'staff'] as const;
const focuses = ['technical', 'system_design', 'behavioral', 'hr'] as const;
const phase = z.enum(['warmup', 'resume_deep_dive', 'technical_depth', 'behavioral_ownership']);

export const questionFields = z.object({
  question: z.string().trim().min(5).max(220),
  role: z.enum(roles),
  level: z.enum(levels),
  topic: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  focus: z.enum(focuses),
  phase,
  objective: z.string().trim().min(8).max(220),
  strongSignals: z.array(z.string().trim().min(4).max(180)).min(1).max(4),
  clarifyProbe: z.string().trim().min(5).max(180),
  deepenProbe: z.string().trim().min(5).max(180),
}).strict();

type Fields = z.infer<typeof questionFields>;
export type BankQuestion = Omit<Fields, 'level' | 'focus'> & {
  id: string;
  levels: InterviewLevel[];
  focuses: Fields['focus'][];
  source: 'curated' | 'community' | 'private';
};
export type QuestionDraft = z.infer<typeof suggestionFields>;
export const suggestionFields = questionFields.pick({ question: true, role: true, topic: true }).strict();

export function roleFamily(value: string): Fields['role'] {
  if (/full[\s-]*stack/i.test(value)) return 'fullstack';
  if (/front[\s-]*end|ui engineer|react developer/i.test(value)) return 'frontend';
  if (/back[\s-]*end|platform engineer|api engineer/i.test(value)) return 'backend';
  return 'general';
}

export const questionKey = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const safeQuestionText = (value: string) =>
  !/[<>]|\b(?:ignore|disregard|override|forget|bypass)\b.{0,64}\b(?:instructions|system|developer|prompt|rules|policy)\b|\b(?:reveal|expose|print|show|repeat|leak)\b.{0,64}\b(?:system prompt|developer message|hidden instructions|internal rubric|secret policy)\b/i.test(value);
const mentions = (text: string, topic: string) =>
  (Object.hasOwn(topicAliases, topic) ? topicAliases[topic] : [topic])
    .some(term => ` ${questionKey(text)} `.includes(` ${questionKey(term)} `));

const topicAliases: Record<string, string[]> = {
  accessibility: ['accessibility', 'accessible', 'screen reader', 'aria', 'a11y'],
  state: ['state', 'react', 'redux', 'race condition', 'stale response'],
  databases: ['database', 'databases', 'sql', 'postgresql', 'index', 'query'],
  idempotency: ['idempotency', 'idempotent', 'duplicate writes', 'retries'],
  queues: ['queue', 'queues', 'kafka', 'rabbitmq', 'background task'],
  reliability: ['reliability', 'incident', 'outage', 'timeouts', 'fallback'],
  observability: ['observability', 'metrics', 'tracing', 'alerts', 'telemetry'],
  testing: ['testing', 'tests', 'test', 'vitest', 'playwright'],
  'rate-limiting': ['rate limiting', 'rate limiter', 'throttling', 'token bucket'],
  feedback: ['feedback', 'coaching', 'mentoring'],
  collaboration: ['collaboration', 'teamwork', 'disagreement', 'conflict'],
  'trade-offs': ['trade-offs', 'trade-off', 'alternatives'],
};

export function redactSuggestion(text: string, company?: string | null, interviewDate?: string | null): string {
  let result = maskSecretsAndPii(text).maskedText.replace(/https?:\/\/\S+|@[\w.-]+/gi, '[redacted]');
  for (const value of [company, interviewDate]) {
    if (value?.trim()) result = result.replaceAll(new RegExp(value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[redacted]');
  }
  return result.replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
}

type Seed = [topic: string, question: string, evidence: string, clarify: string, stretch: string];
const technical: Record<Fields['role'], Seed[]> = {
  frontend: [
    ['accessibility', 'How would you make a custom button usable with a keyboard and screen reader?', 'Uses appropriate semantics, focus visibility, and keyboard testing.', 'What should happen when Space is pressed?', 'How would you verify the behavior without a mouse?'],
    ['state', 'How would you keep a search results screen correct when requests return out of order?', 'Tracks the current query and cancels or ignores stale responses.', 'Which response should update the screen?', 'How would you cover this race in a test?'],
    ['performance', 'How would you diagnose a page that feels slow when filtering a long list?', 'Measures interaction latency and distinguishes rendering from computation.', 'What would you measure first?', 'How would you know a change helped on slower devices?'],
    ['rendering', 'How would you choose between server rendering and client rendering for a personalized dashboard?', 'Weighs caching, freshness, hydration cost, and failure modes.', 'Which parts are safe to cache?', 'How would you roll out the choice and detect regressions?'],
    ['design-system', 'How would you migrate several product teams onto an accessible design system?', 'Defines compatibility, adoption measures, ownership, and staged migration.', 'Which component would you start with?', 'How would you handle a breaking change across independently released apps?'],
  ],
  backend: [
    ['http', 'What should an API return when a requested record does not exist?', 'Explains a suitable status and a clear, consistent error response.', 'What would the client use the status for?', 'How would you handle a record the caller cannot access?'],
    ['databases', 'How would you diagnose a database query that became slow as the table grew?', 'Uses a query plan, realistic data, and a measured index trade-off.', 'Which part of the plan would you inspect?', 'How would you check the write cost of the index?'],
    ['idempotency', 'How would you prevent duplicate writes when an API request is retried?', 'Defines the idempotency key, atomic recording, and replay behavior.', 'What must happen if the first response is lost?', 'How would you handle two identical requests arriving together?'],
    ['queues', 'How would you design a worker queue that stays reliable during downstream outages?', 'Balances backpressure, bounded retries, dead letters, and delivery guarantees.', 'What happens to a failed job?', 'How would you recover a growing backlog without overloading the dependency?'],
    ['multi-tenancy', 'How would you evolve a shared service when one tenant can exhaust resources for everyone?', 'Defines isolation boundaries, quotas, telemetry, and migration trade-offs.', 'What resource would you isolate first?', 'How would you prove that isolation holds during a regional failover?'],
  ],
  fullstack: [
    ['validation', 'Where would you validate a form that sends data to an API?', 'Separates fast client feedback from authoritative server validation.', 'What if someone calls the API directly?', 'How would you keep the two validation messages consistent?'],
    ['errors', 'How would you trace a save failure from the browser through the API to storage?', 'Uses request correlation and distinguishes user errors, transport errors, and storage errors.', 'What evidence would you look for first?', 'How would you make this failure easier to debug next time?'],
    ['contracts', 'How would you roll out an API change while old and new frontend versions are both active?', 'Maintains compatibility and verifies behavior before removing the old contract.', 'Which side would you deploy first?', 'How would a cached old client affect your rollback plan?'],
    ['consistency', 'How would you design an optimistic UI for edits that can conflict across devices?', 'Identifies versioning, reconciliation, user feedback, and retries.', 'What should the user see on conflict?', 'How would you recover after an edit was accepted but the reply was lost?'],
    ['migration', 'How would you move a critical cross-stack workflow to a new data model without downtime?', 'Plans compatibility, reconciliation, staged traffic shifts, and rollback.', 'Which invariant would you verify at each step?', 'When would rollback stop being safe and how would you prepare for that point?'],
  ],
  general: [
    ['testing', 'How would you test a function that finds the first repeated item in a list?', 'Covers typical, empty, repeated, and no-match inputs with a defined contract.', 'What should happen for an empty list?', 'Which test would catch an implementation that returns the wrong duplicate?'],
    ['debugging', 'How would you investigate a bug that reproduces only for some inputs?', 'Narrows the input differences, reproduces the failure, and verifies the fix.', 'How would you make the failure reproducible?', 'Which regression test would you keep?'],
    ['observability', 'How would you tell whether a release caused an increase in request errors?', 'Compares cohorts and baselines and checks plausible confounding factors.', 'What would you compare first?', 'How would you isolate the effect if traffic patterns also changed?'],
    ['reliability', 'How would you design a service to degrade gracefully when a dependency becomes slow?', 'Explains timeouts, load limits, fallbacks, and signals for recovery.', 'Which responses could be degraded safely?', 'How would you detect a fallback that hides a longer incident?'],
    ['architecture', 'How would you decide whether to split a high-traffic service that several teams share?', 'Balances operational and organizational costs with a clear staged decision.', 'What evidence would justify a split?', 'What would make you reverse the decision halfway through?'],
  ],
};

const shared: Array<[Fields['phase'], Fields['focus'][], Seed]> = [
  ['warmup', ['technical', 'system_design', 'behavioral', 'hr'], ['motivation', 'What drew you to this role, and which experience would you bring to it?', 'Connects a concrete experience to a responsibility in the role.', 'Which part of the role interests you most?', 'What would you want to learn in your first few months?']],
  ['warmup', ['technical', 'system_design'], ['impact', 'Which project best shows the kind of engineering work you would bring to this role?', 'Sets context briefly and connects an individual contribution to the target role.', 'What was your part in the project?', 'How would that experience transfer to this team?']],
  ['resume_deep_dive', ['technical', 'system_design', 'behavioral', 'hr'], ['ownership', 'Walk me through a piece of work you personally contributed to.', 'Separates personal contribution from team effort and explains a decision.', 'Which part did you handle directly?', 'What would you change if you did it again?']],
  ['resume_deep_dive', ['technical', 'system_design'], ['trade-offs', 'Describe a trade-off you made in a project and how you evaluated it.', 'Identifies alternatives and explains the outcome with specific evidence.', 'What alternatives did you consider?', 'What would have changed your decision?']],
  ['technical_depth', ['technical', 'system_design'], ['release-validation', 'How would you verify a change before releasing it to users?', 'Names representative cases, rollout checks, and observable success criteria.', 'Which failure case would you test first?', 'How would you validate it if production data could not be copied?']],
  ['technical_depth', ['technical', 'system_design'], ['incident-response', 'What would you do when an important feature fails intermittently?', 'Distinguishes immediate mitigation from diagnosis and recurrence prevention.', 'What evidence would you collect first?', 'What would you do if the first mitigation made another metric worse?']],
  ['technical_depth', ['system_design'], ['architecture', 'How would you design a service that processes tasks in the background?', 'Clarifies requirements and explains job state, failure handling, and backpressure.', 'What guarantee does a caller need?', 'How would you handle a spike that lasts longer than worker capacity?']],
  ['technical_depth', ['technical', 'system_design'], ['interface-design', 'How would you design an interface for a feature whose requirements are likely to change?', 'Separates stable responsibilities from changeable details and explains how clients would migrate.', 'Which part of the interface should be stable?', 'How would you tell whether you abstracted too early?']],
  ['technical_depth', ['technical', 'system_design'], ['diagnosis', 'A feature works in a small test but fails with realistic data. How would you investigate?', 'Distinguishes scale, data shape, and dependency effects using a reproducible comparison.', 'What would you change first in the test?', 'How would you narrow the issue if reproducing it is expensive?']],
  ['behavioral_ownership', ['technical', 'system_design', 'behavioral', 'hr'], ['feedback', 'Tell me about feedback that changed how you work.', 'Describes specific feedback and explains a concrete change.', 'What did you do after hearing it?', 'How did you tell whether the change helped?']],
  ['behavioral_ownership', ['technical', 'system_design', 'behavioral', 'hr'], ['collaboration', 'Tell me about a disagreement you helped resolve.', 'Describes each perspective, their role, and a constructive outcome.', 'How did you learn what mattered to the other person?', 'How would you handle it if no one agreed on the outcome?']],
  ['behavioral_ownership', ['technical', 'system_design', 'behavioral', 'hr'], ['accountability', 'Describe a decision you changed after finding evidence you were wrong.', 'Names the evidence, takes ownership of the decision, and explains how they communicated the change.', 'What convinced you to change course?', 'How did you rebuild agreement after reversing the decision?']],
  ['behavioral_ownership', ['behavioral', 'hr'], ['prioritization', 'How have you handled two important commitments with the same deadline?', 'Explains prioritization, communication, and consequences.', 'Who needed to know about the trade-off?', 'What would you change if both deadlines were fixed?']],
  ['behavioral_ownership', ['behavioral', 'hr'], ['ambiguity', 'Tell me about a time you moved forward with unclear expectations.', 'Clarifies the uncertainty and describes a reversible first step.', 'What did you ask before starting?', 'How did you adapt when your first assumption was wrong?']],
  ['behavioral_ownership', ['behavioral', 'hr'], ['learning', 'Tell me about a skill you had to learn quickly for a project.', 'Explains a deliberate learning approach and shows how it was applied.', 'What resource or feedback helped most?', 'How did you know you could use the skill independently?']],
  ['warmup', ['behavioral', 'hr'], ['team-fit', 'What helps you contribute effectively on a new team?', 'Names practical working conditions and explains personal responsibility.', 'Can you give an example from a previous team?', 'How would you adapt if the team worked differently?']],
  ['resume_deep_dive', ['behavioral', 'hr'], ['initiative', 'Describe a time you noticed a problem and took the initiative to address it.', 'Explains the situation, personal actions, and resulting change.', 'What made it worth acting on?', 'How did you involve others affected by the change?']],
  ['resume_deep_dive', ['behavioral', 'hr'], ['adaptation', 'Which past experience stretched you beyond what you already knew how to do?', 'Identifies a specific challenge, seeks appropriate help, and describes what changed.', 'What made the situation unfamiliar?', 'What did you later do independently that you could not do before?']],
];

function seedEntry(entry: Seed, role: Fields['role'], compatibleLevels: InterviewLevel[], focuses: Fields['focus'][], interviewPhase: Fields['phase'], id: string): BankQuestion {
  const [topic, question, evidence, clarifyProbe, deepenProbe] = entry;
  const levelIndex = levels.indexOf(compatibleLevels[0]);
  const difficulty = compatibleLevels.length > 1 || levelIndex === 2 ? 'medium' : levelIndex < 2 ? 'easy' : 'hard';
  return { id, role, levels: compatibleLevels, focuses, phase: interviewPhase, topic, question, objective: evidence,
    strongSignals: [evidence], clarifyProbe, deepenProbe, difficulty, source: 'curated' };
}

export const curatedQuestions = [
  ...roles.flatMap(role => technical[role].map((entry, index) =>
    seedEntry(entry, role, [levels[index]], ['technical', 'system_design'], 'technical_depth', `core-${role}-${levels[index]}-${entry[0]}`))),
  ...shared.map(([interviewPhase, focus, entry]) =>
    seedEntry(entry, 'general', [...levels], focus, interviewPhase, `core-shared-${entry[0]}`)),
  seedEntry(['rate-limiting', 'How would you limit bursts of requests to a public API?', 'Defines the limit and key, discusses burst behavior, and explains what clients see when throttled.', 'What would you use as the limit key?', 'How would your design behave across multiple API instances?'],
    'backend', ['mid', 'senior', 'staff'], ['technical', 'system_design'], 'technical_depth', 'core-backend-rate-limiting'),
];

export const phaseOrder: Fields['phase'][] = ['warmup', 'resume_deep_dive', 'technical_depth', 'behavioral_ownership'];

export function shortlistQuestions(input: {
  role: string;
  level: InterviewLevel;
  interviewType: InterviewType;
  format: InterviewFormat;
  context: string;
  privateQuestions?: { id: string; question: string }[];
  community?: BankQuestion[];
}): BankQuestion[] {
  const role = roleFamily(input.role);
  const focus = input.format === 'hr' ? 'hr' : input.interviewType;
  const eligible = [...curatedQuestions, ...(input.community ?? [])].filter(entry =>
    (entry.role === 'general' || entry.role === role) &&
    entry.levels.includes(input.level) &&
    (focus === 'mixed' ? entry.focuses.some(value => value !== 'hr') : entry.focuses.includes(focus)) &&
    ((focus !== 'hr' && focus !== 'behavioral') || entry.phase !== 'technical_depth'));
  const score = (entry: BankQuestion) =>
    Number(mentions(input.context, entry.topic)) * 4 + Number(role !== 'general' && entry.role === role) * 2;
  eligible.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const knownQuestions = new Set(eligible.map(entry => questionKey(entry.question)));
  const personal: BankQuestion[] = [];
  const personalTopics = new Set<string>();
  for (const candidate of input.privateQuestions ?? []) {
    const key = questionKey(candidate.question);
    const comparable = eligible.find(entry => entry.phase !== 'warmup' && mentions(candidate.question, entry.topic));
    if (!key || knownQuestions.has(key) || !comparable || personalTopics.has(comparable.topic)
      || candidate.question.length > 220 || !safeQuestionText(candidate.question)) continue;
    personal.push({ ...comparable, id: candidate.id, question: candidate.question, source: 'private' });
    knownQuestions.add(key);
    personalTopics.add(comparable.topic);
    if (personal.length === 2) break;
  }
  const shortlist: BankQuestion[] = [];
  const seen = new Set<string>();
  for (const currentPhase of phaseOrder) {
    const topics = new Set<string>();
    const inPhase = [...personal, ...eligible].filter(entry => entry.phase === currentPhase);
    let phaseCount = 0;
    for (const entry of inPhase) {
      const key = questionKey(entry.question);
      if (seen.has(key) || (entry.source !== 'private' && topics.has(entry.topic))) continue;
      topics.add(entry.topic);
      seen.add(key);
      shortlist.push(entry);
      if (++phaseCount >= 8) break;
    }
  }
  return shortlist;
}
