import { ArrowRight, Braces, Code2, FileSearch, Mic, ScanText, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import DashboardTextReveal from './DashboardTextReveal';
import { LanguageLogo } from './ui/LanguageSelect';

const heroLanguages = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'go', label: 'Go' },
];

type PreviewStep = {
  label: string;
  title: string;
  text?: string;
  code?: string;
  status?: string;
  learnerReply?: string;
  evidence?: string;
};

export const flagshipFeatures = [
  {
    title: 'Mock interview',
    shortTitle: 'Mock Interview',
    route: '/mock-interview',
    action: 'Start a mock interview',
    icon: Mic,
    description: 'Practice for a role or use your resume. Answer follow-up questions and review feedback grounded in what you said.',
    steps: [
      { label: 'Mock Interview', title: 'Two Sum', text: 'Return the indices of two numbers that add up to a target.' },
      { label: 'Code Editor', title: 'Example test case', text: 'For nums = [2, 7, 11, 15] and target = 9, the function returns [0, 1].' },
      { label: 'Session Summary', title: 'Feedback on your approach', text: 'Using a hash map makes lookup O(1) on average, so the full scan runs in O(n) time. Explain why you check for the complement before storing the current number.' },
    ],
  },
  {
    title: 'AI Code Editor',
    shortTitle: 'Code Editor',
    route: '/editor',
    action: 'Open the editor',
    icon: Braces,
    description: 'Write and run code in your browser. Use autocomplete for the next line or ask the editor agent for a larger change.',
    steps: [
      { label: 'Autocomplete', title: 'unique.ts', code: 'function unique(values: number[]) {\n  return [...new Set(values)];\n}', text: 'Suggested completion for the return statement.' },
      { label: 'Editor agent', title: 'Proposed test', code: 'expect(unique([2, 2, 1]))\n  .toEqual([2, 1]);', text: 'The agent adds a test for duplicates and verifies that insertion order is preserved.' },
      { label: 'Run result', title: 'Test output', code: 'unique([2, 2, 1])\n→ [2, 1]', text: 'Removes duplicates and preserves insertion order.', status: 'Sample test passed' },
    ],
  },
  {
    title: 'Live Coach',
    shortTitle: 'Live Coach',
    route: '/editor',
    action: 'Open the editor for Live Coach',
    icon: Sparkles,
    description: 'Get a targeted hint when you’re stuck. Choose whether to share your editor code for additional context.',
    steps: [
      { label: 'Ask', title: 'Learner', text: 'My loop skips the last item. Where should I look?', code: 'for (let i = 0; i < items.length - 1; i++)' },
      { label: 'Get a hint', title: 'Coach', text: 'Try a one-item array. With length 1, what does your condition evaluate to before the first iteration?' },
      { label: 'Check the fix', title: 'Coach', text: 'Use the array length as the exclusive upper bound. The last valid index is length minus one.', code: 'for (let i = 0; i < items.length; i++)' },
    ],
  },
  {
    title: 'Problem Arena',
    shortTitle: 'Problems',
    route: '/problems',
    action: 'Browse coding problems',
    icon: Code2,
    description: 'Solve interview problems, run test cases, and examine the result for tricky inputs.',
    steps: [
      { label: 'Problem', title: 'Valid Palindrome', text: 'Determine whether a string reads the same in both directions after ignoring case and punctuation.', status: 'Strings · Two pointers' },
      { label: 'Solution', title: 'palindrome.js', code: 'const clean = s.toLowerCase()\n  .replace(/[^a-z0-9]/g, "");\nreturn clean === [...clean].reverse().join("");', text: 'Normalize the input, then compare it with its reverse.' },
      { label: 'Test results', title: 'Sample test run', code: '"Race car" → true\n"hello"    → false\n"!"        → true', text: 'The punctuation-only input normalizes to an empty string.', status: '3 of 3 sample cases passed' },
    ],
  },
  {
    title: 'Resume Analyzer',
    shortTitle: 'Resume',
    route: '/resume',
    action: 'Analyze your resume',
    icon: ScanText,
    description: 'Find vague bullets and see how to describe your contribution with specific, verifiable evidence.',
    steps: [
      { label: 'Resume excerpt', title: 'Backend internship', text: 'Worked on APIs and improved performance.' },
      { label: 'Analysis', title: 'Add evidence', text: 'The bullet omits the endpoint you changed, what you did, and how you measured performance.' },
      { label: 'Example rewrite', title: 'Revised sample bullet', text: 'Added an index to the search endpoint, cutting p95 latency from 420 ms to 260 ms in staging.' },
    ],
  },
  {
    title: 'Code Review',
    shortTitle: 'Code Review',
    route: '/review',
    action: 'Explore code review',
    icon: FileSearch,
    description: 'Review multi-file changes, explain where a bug comes from, and verify your fix.',
    steps: [
      { label: 'Inspect', title: 'settings.ts', code: 'const limit = input.limit || 10;', text: 'A limit of zero should disable retries. What happens when a caller supplies zero?' },
      { label: 'Review', title: 'Review comment', text: 'Logical OR falls back for zero. Keep zero and use the default only for null or undefined.' },
      { label: 'Verify', title: 'settings.test.ts', code: 'const limit = input.limit ?? 10;\nexpect(getLimit({ limit: 0 })).toBe(0);', text: 'The regression test checks the zero-retry case.', status: 'Sample regression test passed' },
    ],
  },
] satisfies Array<{
  title: string;
  shortTitle: string;
  route: string;
  action: string;
  icon: typeof Mic;
  description: string;
  steps: PreviewStep[];
}>;

export default function DashboardHero() {
  const location = useLocation();

  return (
    <section className="dash-hero" aria-labelledby="dashboard-title">
      <div className="dash-hero-copy">
        <DashboardTextReveal
          as="h1"
          id="dashboard-title"
          className="dash-hero-title"
          text="Practice coding and interviews like the real thing."
          lineBreakBefore="like"
          accentPhrase="like the real thing."
        />
        <DashboardTextReveal
          as="p"
          className="dash-intro"
          text="Code in an integrated AI editor, ask Live AI for guidance, then practice interviews and review feedback grounded in your answers."
        />
        <div className="dash-actions">
          <Link className="dash-button dash-button-primary" to="/mock-interview" state={{ backgroundLocation: location }}>
            Get Started For Free <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <div className="dash-supported">
          <span>Supported in:</span>
          <ul aria-label="Featured supported languages">
            {heroLanguages.map(({ id, label }) => (
              <li key={id}><LanguageLogo id={id} />{label}</li>
            ))}
          </ul>
        </div>
      </div>
      <figure className="dash-hero-visual">
        <img
          src="/brand/mock-interview-preview.png"
          alt="Mock interview workspace showing a Python linked list cycle solution, interviewer question, candidate response, and AI evaluation."
          width="708"
          height="424"
        />
      </figure>
    </section>
  );
}
