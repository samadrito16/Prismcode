import mastery from '../../data/masteryAiCatalog.json' with { type: 'json' };
import review from '../../data/reviewAiCatalog.json' with { type: 'json' };
import practical from '../../data/practicalCatalog.json' with { type: 'json' };

type MasteryEntry = (typeof mastery)[number];
type ReviewEntry = (typeof review)[number];
type PracticalEntry = (typeof practical)[number];

export type StudioChallenge =
  | { owner: 'mastery'; entry: MasteryEntry }
  | { owner: 'review'; entry: ReviewEntry }
  | { owner: 'role_specific'; entry: PracticalEntry };

const studioById = new Map<string, StudioChallenge>();
const studios: StudioChallenge[] = [
  ...mastery.map(entry => ({ owner: 'mastery' as const, entry })),
  ...review.map(entry => ({ owner: 'review' as const, entry })),
  ...practical.map(entry => ({ owner: 'role_specific' as const, entry })),
];
for (const studio of studios) {
  studioById.set(studio.entry.id, studio);
  studioById.set(studio.entry.slug, studio);
}

export function getStudioChallenge(id?: string): StudioChallenge | undefined {
  return id ? studioById.get(id) : undefined;
}

export function masteryPatternTerms(entry: MasteryEntry): string[] {
  return [...entry.avoidKeywords, entry.pattern.replaceAll('_', ' ')];
}

export function masteryPatternMatcher(terms: string[]): RegExp | undefined {
  const alternatives = terms.map(term => term.trim().split(/[\s_-]+/)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s_-]+')).filter(Boolean);
  return alternatives.length ? new RegExp('\\b(?:' + alternatives.join('|') + ')\\b', 'gi') : undefined;
}

// This projection is the only catalog data used to build a provider prompt.
export function buildStudioBrief(studio: StudioChallenge, masteryDiagnosed: boolean): string {
  if (studio.owner === 'mastery') {
    const { entry } = studio;
    const parts = [
      entry.title,
      entry.statement.description,
      ...entry.statement.constraints,
      ...entry.statement.examples.slice(0, 2).map(example => example.input + ' → ' + example.output),
      ...entry.patternClues,
    ];
    if (masteryDiagnosed && entry.scaleBenchmark) parts.push(JSON.stringify(entry.scaleBenchmark));
    const brief = parts.join('\n');
    const matcher = !masteryDiagnosed && masteryPatternMatcher(masteryPatternTerms(entry));
    return matcher ? brief.replace(matcher, 'the underlying pattern') : brief;
  }
  if (studio.owner === 'review') {
    const { entry } = studio;
    return [entry.title, entry.context, 'Project files: ' + entry.files.map(file => file.path).join(', ')].join('\n');
  }
  const { entry } = studio;
  return [entry.title, 'Track: ' + entry.track, entry.description, ...entry.requirements,
    ...(entry.designSpecs ?? []), 'Project files: ' + entry.files.map(file => file.path).join(', ')].join('\n');
}
