import snapshot from '../../data/siteDocsSnapshot.json' with { type: 'json' };
import { config } from '../../config.js';

interface Document {
  title: string;
  path: string;
  answer: string;
  queries: string[];
}

const docs: Document[] = [
  { title: 'Overview', path: '/dashboard', answer: snapshot.overview, queries: ['what is prismcode', 'prismcode overview', 'what can i do on prismcode', 'dashboard overview', 'platform features'] },
  { title: 'Problem Library', path: '/problems', answer: 'Use Problems to browse algorithmic coding exercises, filter by topic, difficulty, or spaced-review due status, and open any challenge in the workspace.',
    queries: ['find practice problems', 'problem library', 'search coding questions', 'filter exercises', 'problems list', 'review due problems'] },
  { title: 'Coding Workspace & Visual Scrubber', path: '/workspace', answer: 'The Coding Workspace includes a Monaco editor, custom test cases, problem notes, community solutions, AI Coach hints, and the Visual Scrubber for stepping through Python call stacks and memory heap traces.',
    queries: ['coding workspace', 'visual scrubber', 'call stack inspector', 'memory heap', 'python trace', 'custom test cases', 'problem notes', 'solutions tab'] },
  { title: 'Learning Paths', path: '/learning-paths', answer: 'Learning Paths arrange practice problems into structured modules with guided ordering and completion progress tracking.',
    queries: ['learning paths', 'start a study path', 'guided curriculum', 'next module', 'dsa roadmap'] },
  { title: 'Daily Challenges', path: '/daily-challenges', answer: 'Select Daily Challenges from the Practice menu or the Dashboard to find today’s coding problem, your solving streak, and past daily challenges.',
    queries: ['daily challenge', 'today coding problem', 'daily history', 'daily streak', 'problem of the day'] },
  { title: 'My Progress & Spaced Repetition', path: '/progress', answer: 'Open Progress for topic mastery breakdowns, practice analytics, achievement badges, and spaced repetition. Review intervals grow from 3 to 7 to 21 days after successful reviews.',
    queries: ['my progress', 'progress tracking', 'activity history', 'spaced repetition', 'spaced review', 'topic mastery', 'review intervals', 'analytics', 'leitner box'] },
  { title: 'Year Planner', path: '/year', answer: 'Use Year Planner to map weekly and daily habits, set Q1–Q4 goals, and enable the Adaptive Placement Plan synced with Pattern Mastery.',
    queries: ['year planner', 'plan my studies', 'study calendar', 'practice habits', 'weekly focus', 'quarter goals', 'adaptive placement plan'] },
  { title: 'Pattern Mastery', path: '/mastery', answer: 'Pattern Mastery offers clue diagnosis quizzes, progressive locked hints, fill-in-the-blank drills, brute-force comparisons, and coding practice across 25 algorithmic blueprints.',
    queries: ['pattern mastery', 'pattern drills', 'fill in drills', 'pattern diagnosis', 'algorithmic blueprints', 'clue quiz'] },
  { title: 'Code Editor', path: '/editor', answer: 'Use the standalone Code Editor to write and run custom code in JavaScript, TypeScript, Python, C, C++, Java, Rust, or Go. JavaScript/TypeScript run in browser workers, Python runs via Pyodide, and compiled languages run in isolated backend sandboxes.',
    queries: ['standalone code editor', 'code editor', 'run my code', 'execution engines', 'python runtime', 'pyodide', 'supported languages', 'sandbox'] },
  { title: 'Execution Limits', path: '/editor',
    answer: `The daily server execution caps are ${config.dailyExecutionLimitGuest} for guests, ${config.dailyExecutionLimitFree} for Free, ${config.dailyExecutionLimitPro} for Pro, and ${config.dailyExecutionLimitPremium} for Premium. The quota resets at midnight UTC.`,
    queries: ['execution quota', 'compiler limits', 'code run limit', 'daily runs', 'execution reset', 'server runs'] },
  { title: 'AI Coach, Credits & Modes', path: '/dashboard', answer: 'Ask PrismCode AI offers Concept Q&A (uses 1 credit), Site Help (always free), Live Voice Coach for interactive debugging, and problem-scoped AI Coach hints. Your remaining monthly credits appear at the top right of the drawer.',
    queries: ['ai credits', 'ai quota', 'coach credits', 'ai credit reset', 'concept question cost', 'live coach', 'voice coach', 'concept qa', 'site help', 'ai drawer'] },
  { title: 'Debugging Arena', path: '/review', answer: 'Debugging Arena contains multi-file buggy repositories. Open a scenario to inspect file diffs, unlock progressive hints, and run the scenario test suite.',
    queries: ['debugging arena', 'review studio', 'find a bug exercise', 'multi file review', 'file diff viewer'] },
  { title: 'Role-Specific Workspaces', path: '/role-specific', answer: 'Role-Specific Workspaces provide realistic frontend, backend, and SQL multi-file tasks with automated role-specific test verification.',
    queries: ['role specific workspace', 'frontend projects', 'backend projects', 'sql pipeline', 'role specific tasks'] },
  { title: 'Mock Interviews', path: '/interview', answer: 'Start a timed practice interview from the Interview hub. Focus Guard monitors tab switches and AI coaching stays locked during the live round until the scorecard debrief unlocks.',
    queries: ['mock interview', 'interview hub', 'interview debrief', 'interview scorecard', 'focus guard', 'timed interview'] },
  { title: 'Placement Mocks', path: '/placement', answer: 'The Placement hub has company-style aptitude, CS fundamentals, SQL, résumé prep, and timed mock assessments with a virtual calculator and post-submission scorecards.',
    queries: ['placement mocks', 'placement practice', 'placement assessment', 'placement scorecard', 'aptitude', 'cs fundamentals', 'sql practice', 'resume prep', 'virtual calculator'] },
  { title: 'Contests & Campus Arena', path: '/contests', answer: 'Open Contests for weekend proctored rounds and Campus Arena college standings. AI coaching is locked during live contests and unlocks for upsolving after the round ends.',
    queries: ['contest schedule', 'contest rules', 'contest arena', 'contest upsolve', 'weekly contest', 'proctored rules', 'fair play', 'campus arena', 'campus cup'] },
  { title: 'Leaderboard', path: '/leaderboard', answer: 'Open Leaderboard to browse community rankings, top problem solvers, and active streaks.',
    queries: ['leaderboard', 'community ranking', 'global rankings', 'top coders'] },
  { title: 'Profile, Certificates & Verification', path: '/profile', answer: 'Open Profile to edit your bio and avatar, unlock verifiable skill badges, claim official certificates from eligible tracks, share credentials to LinkedIn, or preview your public profile link.',
    queries: ['profile', 'claim certificate', 'certificates', 'verified badge', 'public profile', 'verify certificate', 'linkedin share', 'edit profile', 'avatar'] },
  { title: 'Account, Sign In & Password Reset', path: '/settings', answer: 'Sign in with email/password or Google and GitHub SSO. If you forgot your password, use Forgot Password on the sign-in screen, or verify your email from Profile and Settings.',
    queries: ['sign in', 'login', 'google login', 'github login', 'forgot password', 'reset password', 'verify email', 'account login', 'logout'] },
  { title: 'Settings & Appearance', path: '/settings', answer: 'Open Settings to switch dark/light mode, pick a color palette (Onyx, Frost, Copper, Crimson, Dune), adjust font size and typeface, configure privacy visibility, or link Year Planner.',
    queries: ['account settings', 'change theme', 'dark mode', 'light mode', 'profile settings', 'privacy settings', 'color palette', 'font size', 'typography'] },
  { title: 'Privacy Policy', path: '/privacy', answer: 'The Privacy Policy explains information collection and use, cookies and local storage, privacy controls, third-party subprocessors, and data retention.',
    queries: ['privacy policy', 'what data do you collect', 'information collection', 'data retention', 'cookies local storage', 'delete my account', 'privacy rights',
      ...snapshot.policies.privacy] },
  { title: 'Terms of Service', path: '/terms', answer: 'The Terms of Service covers account rules, fair play, compiler use, warranty disclaimers, and how to contact PrismCode about the terms.',
    queries: ['terms of service', 'platform terms', 'account rules', 'legal terms', 'acceptable use', ...snapshot.policies.terms] },
  ...snapshot.guideSections.map(section => ({
    title: section.title,
    path: section.path,
    answer: section.answer,
    queries: section.queries,
  })),
];

// Public roadmap descriptions augment the search vocabulary. Reviewed route help supplies the answer.
const roadmapText = new Map(snapshot.roadmap.map(entry => [entry.path, entry.title + ' ' + entry.description]));
const stopWords = new Set('a an and are as at can could do does for from how i in is it me my of on or please show that the to use using want was what when where which who with would you your prismcode open find about get see view check access explain tell help page section feature'.split(' '));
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

function isOneEditAway(word: string, candidate: string): boolean {
  if (Math.min(word.length, candidate.length) < 4 || Math.abs(word.length - candidate.length) > 1) return false;
  const first = [...word].findIndex((letter, index) => letter !== candidate[index]);
  if (first === -1) return candidate.length === word.length + 1;
  if (word.length < candidate.length) return word.slice(first) === candidate.slice(first + 1);
  if (word.length > candidate.length) return word.slice(first + 1) === candidate.slice(first);
  return word.slice(first + 1) === candidate.slice(first + 1)
    || (word[first] === candidate[first + 1] && word[first + 1] === candidate[first]
      && word.slice(first + 2) === candidate.slice(first + 2));
}

function isTypoMatch(input: Set<string>, alias: Set<string>): boolean {
  if (input.size !== alias.size) return false;
  const unmatched = [...input].filter(word => !alias.has(word));
  const candidates = [...alias].filter(word => !input.has(word));
  if (!unmatched.length || (input.size === 1 && unmatched[0].length < 6)) return false;
  // Each misspelled word must map to a distinct word in the alias.
  return unmatched.every(word => {
    const matches = candidates.filter(candidate => isOneEditAway(word, candidate));
    if (matches.length !== 1) return false;
    candidates.splice(candidates.indexOf(matches[0]), 1);
    return true;
  });
}
const index = docs.map(doc => ({
  doc,
  queries: doc.queries.map(query => ({ exact: phraseWords(query).join(' '), vector: embed(query) })),
  keywords: embed(`${doc.title} ${doc.answer}`),
  related: embed(doc.path === '/dashboard' ? snapshot.features.join(' ') : roadmapText.get(doc.path) ?? ''),
}));
export const SITE_HELP_REFUSAL = "I'm not sure based on PrismCode's documentation. Try naming the page or feature, such as Problems, Learning Paths, Code Editor, or Year Planner.";

export function findSiteHelp(question: string): Pick<Document, 'title' | 'path' | 'answer'> | undefined {
  const words = phraseWords(question);
  const exact = words.join(' ');
  const input = embed(question);
  if (!words.length || words.length > 35) return undefined;
  const matches = index.map(entry => {
    const queryScore = Math.max(...entry.queries.map(alias => {
      if (exact === alias.exact) return 2;
      if (isTypoMatch(input, alias.vector)) return 0.8;
      if (!input.size || ![...alias.vector].some(word => input.has(word))) return 0;
      const overlap = [...input].filter(word => alias.vector.has(word)).length / input.size;
      return overlap >= 0.52 ? cosine(input, alias.vector) + 0.04 * cosine(input, entry.related) : 0;
    }));
    const bodyOverlap = input.size ? [...input].filter(word => entry.keywords.has(word)).length / input.size : 0;
    const keywordScore = bodyOverlap >= 0.55 ? 0.85 * cosine(input, entry.keywords) + 0.04 * cosine(input, entry.related) : 0;
    return { doc: entry.doc, score: Math.max(queryScore, keywordScore) };
  }).sort((a, b) => b.score - a.score);
  if (matches[0].score < 0.45) return undefined;
  if (matches[1] && matches[0].doc.path !== matches[1].doc.path && matches[0].score - matches[1].score < 0.03) {
    return undefined;
  }
  const { title, path, answer } = matches[0].doc;
  return { title, path, answer };
}
