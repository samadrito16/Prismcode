import snapshot from '../../data/siteDocsSnapshot.json' with { type: 'json' };
import { config } from '../../config.js';

interface Document {
  title: string;
  path: string;
  answer: string;
  queries: string[];
}

const docs: Document[] = [
  { title: 'Overview', path: '/dashboard', answer: snapshot.overview, queries: ['what is prismcode', 'prismcode overview', 'what can i do on prismcode'] },
  { title: 'Problem Library', path: '/problems', answer: 'Use Problems to search for coding exercises and filter them by topic, difficulty, and completion.',
    queries: ['find practice problems', 'problem library', 'search coding questions', 'filter exercises'] },
  { title: 'Learning Paths', path: '/learning-paths', answer: 'Learning Paths arrange practice problems into modules with guided ordering and completion progress.',
    queries: ['learning paths', 'start a study path', 'guided curriculum', 'next module'] },
  { title: 'Daily Challenges', path: '/daily-challenges', answer: 'Daily Challenges shows today’s assigned coding problem and your challenge history.',
    queries: ['daily challenge', 'today coding problem', 'daily history', 'daily streak'] },
  { title: 'My Progress', path: '/progress', answer: 'Open Progress for topic mastery, recent activity, and spaced review. Review intervals grow from 3 to 7 to 21 days after successful reviews.',
    queries: ['my progress', 'progress tracking', 'activity history', 'spaced repetition', 'spaced review', 'topic mastery', 'review intervals'] },
  { title: 'Year Planner', path: '/year', answer: 'Use Year Planner to schedule study habits and practice, view due reviews, and track pattern mastery over time.',
    queries: ['year planner', 'plan my studies', 'study calendar', 'practice habits', 'weekly focus'] },
  { title: 'Pattern Mastery', path: '/mastery', answer: 'Pattern Mastery has clue diagnosis, progressive hints, fill-in drills, and coding practice for algorithm patterns.',
    queries: ['pattern mastery', 'pattern drills', 'fill in drills', 'pattern diagnosis'] },
  { title: 'Code Editor', path: '/editor', answer: 'Use the standalone Code Editor to write and run your own code. JavaScript and TypeScript use browser workers, Python uses Pyodide, and several compiled languages run on the backend.',
    queries: ['standalone code editor', 'code editor', 'run my code', 'execution engines', 'python runtime', 'pyodide'] },
  { title: 'Execution Limits', path: '/editor',
    answer: `The daily server execution caps are ${config.dailyExecutionLimitGuest} for guests, ${config.dailyExecutionLimitFree} for Free, ${config.dailyExecutionLimitPro} for Pro, and ${config.dailyExecutionLimitPremium} for Premium. The quota resets at midnight UTC.`,
    queries: ['execution quota', 'compiler limits', 'code run limit', 'daily runs', 'execution reset'] },
  { title: 'AI Credits', path: '/dashboard', answer: 'The AI drawer shows your remaining monthly credits. Site Help and reviewed hints are free, and a live Concept Q&A request uses one credit.',
    queries: ['ai credits', 'ai quota', 'coach credits', 'ai credit reset', 'concept question cost'] },
  { title: 'Debugging Arena', path: '/review', answer: 'Debugging Arena contains multi-file exercises. Open a scenario to inspect files, get hints, and run its tests.',
    queries: ['debugging arena', 'review studio', 'find a bug exercise', 'multi file review'] },
  { title: 'Role-Specific Workspaces', path: '/role-specific', answer: 'Role-Specific Workspaces contain frontend, backend, and SQL projects with task-specific tests.',
    queries: ['role specific workspace', 'frontend projects', 'backend projects', 'sql pipeline'] },
  { title: 'Mock Interviews', path: '/interview', answer: 'Start a timed practice interview from the Interview hub. AI coaching is locked during the live round and the debrief becomes available on the submitted scorecard.',
    queries: ['mock interview', 'interview hub', 'interview debrief', 'interview scorecard'] },
  { title: 'Placement Mocks', path: '/placement', answer: 'The Placement hub has aptitude, CS, SQL, and résumé practice and timed mock assessments. The mock scorecard unlocks after grading.',
    queries: ['placement mocks', 'placement practice', 'placement assessment', 'placement scorecard'] },
  { title: 'Contests', path: '/contests', answer: 'Open Contests to see the schedule and standings. AI coaching is locked during the contest and upsolving is available when the contest ends.',
    queries: ['contest schedule', 'contest rules', 'contest arena', 'contest upsolve', 'weekly contest', 'proctored rules', 'fair play'] },
  { title: 'Leaderboard', path: '/leaderboard', answer: 'Open Leaderboard to browse the community rankings.',
    queries: ['leaderboard', 'community ranking', 'campus cup'] },
  { title: 'Settings', path: '/settings', answer: 'Open Settings to manage your experience, including theme, profile, and privacy preferences.',
    queries: ['account settings', 'change theme', 'dark mode', 'profile settings', 'privacy settings'] },
  { title: 'Privacy Policy', path: '/privacy', answer: 'The Privacy Policy explains information collection and use, cookies and local storage, privacy controls, and data retention.',
    queries: ['privacy policy', 'what data do you collect', 'information collection', 'data retention', 'cookies local storage', 'delete my account', 'privacy rights',
      ...snapshot.policies.privacy] },
  { title: 'Terms of Service', path: '/terms', answer: 'The Terms of Service covers account rules, fair play, compiler use, and how to contact PrismCode about the terms.',
    queries: ['terms of service', 'platform terms', 'account rules', 'legal terms', 'acceptable use', ...snapshot.policies.terms] },
];

// Public roadmap descriptions augment the search vocabulary. Reviewed route help supplies the answer.
const roadmapText = new Map(snapshot.roadmap.map(entry => [entry.path, entry.title + ' ' + entry.description]));
const stopWords = new Set('a an and are as at can could do does for from how i in is it me my of on or please show that the to use want was what when where which who with would you your prismcode open find about get see view check access explain'.split(' '));
const phraseWords = (text: string) => text.toLowerCase().normalize('NFKC').match(/[a-z0-9]+/g) ?? [];
function embed(text: string): Set<string> {
  return new Set(phraseWords(text).filter(word => !stopWords.has(word)).map(word =>
    word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));
}
function cosine(a: Set<string>, b: Set<string>) {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / Math.sqrt(a.size * b.size || 1);
}
const index = docs.map(doc => ({
  doc,
  queries: doc.queries.map(query => ({ exact: phraseWords(query).join(' '), vector: embed(query) })),
  related: embed(doc.path === '/dashboard' ? snapshot.features.join(' ') : roadmapText.get(doc.path) ?? ''),
}));
export const SITE_HELP_REFUSAL = 'I can only help with questions covered by PrismCode’s documentation.';

export function findSiteHelp(question: string): Pick<Document, 'title' | 'path' | 'answer'> | undefined {
  const words = phraseWords(question);
  const exact = words.join(' ');
  const input = embed(question);
  if (!words.length || words.length > 35) return undefined;
  const matches = index.map(entry => {
    const score = Math.max(...entry.queries.map(alias => {
      if (exact === alias.exact) return 2;
      if (!input.size || ![...alias.vector].some(word => input.has(word))) return 0;
      const overlap = [...input].filter(word => alias.vector.has(word)).length / input.size;
      return overlap >= 0.66 ? cosine(input, alias.vector) + 0.04 * cosine(input, entry.related) : 0;
    }));
    return { doc: entry.doc, score };
  }).sort((a, b) => b.score - a.score);
  if (matches[0].score < 0.76 || matches[0].score - matches[1].score < 0.05) return undefined;
  const { title, path, answer } = matches[0].doc;
  return { title, path, answer };
}
