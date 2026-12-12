import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronRight, Code2, Layers, Mic } from 'lucide-react';
import { motion, useMotionValue, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'motion/react';
import { Link } from 'react-router-dom';
import DashboardAiWorkspacePreview from './DashboardAiWorkspacePreview';
import { getLenis } from '../lib/smoothScroll';
import DashboardTextReveal from './DashboardTextReveal';

const scenes = [
  {
    title: 'Learn the patterns',
    description: 'Learn the two-pointer pattern with an integrated code example and a Live AI Voice Coach hint tied to each move.',
    product: 'Pattern mastery · AI Code Editor · Live AI Voice Coach',
    caption: 'Sample data: a boxed sorted array demonstrates the two-pointer pattern. The integrated AI Code Editor shows the pointer update, and the Live AI Voice Coach asks why the next move is safe. No microphone or live AI is used.',
    takeawayLabel: 'THE PATTERN',
    takeawayTitle: 'Every pointer move has a reason.',
    takeaway: 'Read the pattern, inspect the matching code, and explain the pointer choice with a voice-coach hint.',
    links: [
      { label: 'Open integrated workspace', route: '/workspace/two-sum' },
      { label: 'Learning paths', route: '/learning-paths' },
      { label: 'Pattern mastery', route: '/mastery' },
    ],
  },
  {
    title: 'Put them into practice',
    description: 'Use the integrated AI code editor to build and test the solution, then ask Live AI for a focused hint without leaving the problem.',
    product: 'AI Code Editor + Live AI Voice Coach',
    caption: 'The integrated editor runs sample tests while Live AI Coach reads the current problem and code to offer a focused question about the next safe pointer move.',
    takeawayLabel: 'AI THAT GUIDES',
    takeawayTitle: 'Stay in control of the solution.',
    takeaway: 'Run the solution, watch the active line, and ask for a spoken hint grounded in the current code.',
    links: [
      { label: 'Integrated editor + Live AI', route: '/workspace/two-sum' },
      { label: 'Standalone AI editor', route: '/editor' },
      { label: 'Daily challenges', route: '/daily-challenges' },
      { label: 'Projects', route: '/projects' },
      { label: 'Contests', route: '/contests' },
      { label: 'Leaderboard', route: '/leaderboard' },
    ],
  },
  {
    title: 'Prepare for the interview',
    description: 'Practice explaining your code aloud with Live AI Voice Coach, then try a separate mock interview and follow-up.',
    product: 'Live AI Voice Coach rehearsal + Mock interview',
    caption: 'Sample data: an integrated code excerpt and Live AI Voice Coach prompt help the learner rehearse an explanation. A separate mock interviewer asks why moving the right pointer is safe, followed by a question about unsorted input. No microphone or live AI is used.',
    takeawayLabel: 'INTERVIEW SIGNAL',
    takeawayTitle: 'Explain the why, not just the code.',
    takeaway: 'Rehearse with Live AI Voice Coach, then carry that reasoning into a distinct mock interview.',
    links: [
      { label: 'Interview prep', route: '/interview' },
      { label: 'Progress analytics', route: '/progress' },
    ],
  },
];

const numbers = [1, 2, 4, 7, 11, 15];
const pointerSteps = [
  { left: 0, right: 5, rule: '16 is above 9. Move right inward.' },
  { left: 0, right: 4, rule: '12 is still above 9. Move right inward again.' },
  { left: 0, right: 3, rule: '8 is below 9. Move left inward.' },
  { left: 1, right: 3, rule: 'Exact match. Return 2 and 7.' },
];
const pointerStops = [0, .32, .55, .78];

function useBeat(progress: MotionValue<number>, stops: readonly number[]) {
  const beat = useTransform(progress, (value) => (
    stops.reduce((active, stop, index) => value >= stop ? index : active, 0)
  ));
  const [current, setCurrent] = useState(() => beat.get());
  useMotionValueEvent(beat, 'change', setCurrent);
  return current;
}

function ArrayTrace({ progress }: { progress: MotionValue<number> }) {
  const current = useBeat(progress, pointerStops);
  const { left, right, rule } = pointerSteps[current];
  const coachPrompts = [
    'The sum is above 9. Which pointer move could make it smaller?',
    'The sum is still high. What is the safe next comparison?',
    'Your sum is below 9. What makes moving the left pointer safe?',
    'You found the pair. Explain why the two values meet the target.',
  ];
  const leftX = useTransform(progress, [.68, .78], ['0%', '100%']);
  const rightX = useTransform(progress, [.22, .32, .45, .55], ['500%', '400%', '400%', '300%']);
  const matched = current === pointerSteps.length - 1;

  return (
    <div className="dash-trace" aria-hidden="true">
      <div className="dash-trace-goal"><span>Sorted input</span><strong>Target <b>9</b></strong></div>
      <div className="dash-trace-array">
        <div className="dash-trace-markers">
          <motion.span style={{ x: leftX }}>L <ArrowDown size={13} /></motion.span>
          <motion.span style={{ x: rightX }}>R <ArrowDown size={13} /></motion.span>
        </div>
        <div className="dash-trace-values">
          {numbers.map((value, i) => (
            <span key={value} data-state={i === left || i === right ? (matched ? 'match' : 'pointer') : i < left || i > right ? 'discarded' : 'available'}>
              {value}
            </span>
          ))}
        </div>
      </div>
      <div className="dash-trace-result">
        <strong>{numbers[left]} + {numbers[right]} = {numbers[left] + numbers[right]}</strong>
        <span>{matched && <Check size={16} />}{rule}</span>
      </div>
      <div className="dash-trace-ai">
        <div className="dash-trace-code">
          <span className="dash-ai-label"><Code2 size={14} aria-hidden="true" /> Integrated AI Code Editor</span>
          <code>{current === 2 ? 'if (sum < target) left++;' : current === 3 ? 'return [a[left], a[right]];' : 'else right--;'}</code>
        </div>
        <VoiceCoachPrompt message={coachPrompts[current]} />
      </div>
    </div>
  );
}

const voiceWave = [5, 10, 14, 8, 18, 12, 7, 16, 11, 6, 15, 9, 13, 5];

function VoiceWave() {
  return (
    <span className="dash-voice-wave" aria-hidden="true">
      {voiceWave.map((height, index) => <span key={index} style={{ height }} />)}
    </span>
  );
}

function VoiceCoachPrompt({ message, compact = false }: { message: string; compact?: boolean }) {
  return (
    <div className={`dash-voice-coach ${compact ? 'dash-voice-coach-compact' : ''}`}>
      <span className="dash-ai-label"><Mic size={14} aria-hidden="true" /> Live AI Voice Coach <small>sample</small></span>
      <VoiceWave />
      <p>{message}</p>
    </div>
  );
}

const exchange = [
  { speaker: 'Interviewer', quote: 'Why is it safe to move the right pointer when the sum is too high?' },
  { speaker: 'Learner', quote: 'Moving right inward gives me a smaller number. Moving left inward would only make the sum larger.' },
  { speaker: 'Follow-up', quote: 'What changes if the array is unsorted?' },
];
const interviewStops = [0, .27, .59, .94];
const waveform = [8, 13, 20, 12, 17, 28, 20, 10, 16, 25, 31, 16, 9, 18, 23, 13, 26, 33, 21, 12, 17, 26, 13, 7];

function TranscriptLine({ index, progress }: { index: number; progress: MotionValue<number> }) {
  const { speaker, quote } = exchange[index];
  const start = interviewStops[index];
  const opacity = useTransform(progress, [start, start + .14], [index === 0 ? 1 : 0, 1]);
  const y = useTransform(progress, [start, start + .14], [index === 0 ? 0 : 20, 0]);

  return (
    <motion.div className="dash-transcript-line" data-speaker={speaker} style={{ opacity, y }}>
      <dt>{speaker}</dt>
      <dd>{quote}</dd>
    </motion.div>
  );
}

function InterviewTrace({ progress }: { progress: MotionValue<number> }) {
  const recapOpacity = useTransform(progress, [.76, .94], [0, 1]);
  const recapX = useTransform(progress, [.76, .94], [-14, 0]);
  const waveformMask = useTransform(progress, (value) => `inset(0 ${(1 - value) * 100}% 0 0)`);
  const beat = useBeat(progress, interviewStops);

  return (
    <div className="dash-transcript" aria-hidden="true">
      <div className="dash-transcript-prompt" data-role="mock-interviewer">
        <Mic size={17} />
        <span>Mock interviewer · {exchange[beat]?.speaker ?? 'Practice feedback'}</span>
        <div className="dash-transcript-wave">
          <div>{waveform.map((height, i) => <span key={i} style={{ height }} />)}</div>
          <motion.div style={{ clipPath: waveformMask }}>
            {waveform.map((height, i) => <span key={i} style={{ height }} />)}
          </motion.div>
        </div>
      </div>
      <dl>{exchange.map(({ speaker }, i) => <TranscriptLine key={speaker} index={i} progress={progress} />)}</dl>
      <motion.p className="dash-transcript-recap" style={{ opacity: recapOpacity, x: recapX }}>
        <ChevronRight size={17} /> Practice next: explain why sorting matters and when you would use a hash map.
      </motion.p>
      <div className="dash-interview-coach">
        <div className="dash-interview-code">
          <span className="dash-ai-label"><Code2 size={14} aria-hidden="true" /> AI Code Editor · current line</span>
          <code>{'if (sum > target) right--;'}</code>
        </div>
        <VoiceCoachPrompt compact message="Before the mock interview, explain why moving right makes the sum smaller." />
      </div>
    </div>
  );
}

const previews = [ArrayTrace, DashboardAiWorkspacePreview, InterviewTrace];

function StoryChapter({ index, animate }: { index: number; animate: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start 0.5', 'end 0.6'] });
  const completedProgress = useMotionValue(1);
  const progress = animate ? scrollYProgress : completedProgress;
  const entryOpacity = useTransform(progress, [0, .18], [.7, 1]);
  const entryY = useTransform(progress, [0, .2], [20, 0]);
  const copySide = index % 2 === 0 ? 'left' : 'right';
  const copyStartX = copySide === 'left' ? -52 : 52;
  const copyX = useTransform(progress, [0, .24], [copyStartX, 0]);
  const previewX = useTransform(progress, [0, .24], [-copyStartX, 0]);
  const { title, description, product, caption, takeawayLabel, takeawayTitle, takeaway, links } = scenes[index];
  const Preview = previews[index];
  const takeawayOpacity = useTransform(progress, [.76, .96], [0, 1]);
  const takeawayY = useTransform(progress, [.76, .96], [16, 0]);

  return (
    <section className="dash-story-chapter" data-story-scene={index} data-copy-side={copySide} aria-labelledby={`dashboard-scene-${index}`}>
      <div className="dash-story-track" ref={track}>
        <div className="dash-story-pair" data-copy-side={copySide}>
          <motion.div className="dash-story-chapter-copy" style={{ opacity: entryOpacity, x: copyX, y: entryY }}>
            <DashboardTextReveal as="h3" id={`dashboard-scene-${index}`} text={title} />
            <DashboardTextReveal as="p" text={description} />
            <ul className="dash-story-links">
              {links.map(({ label, route }) => (
                <li key={`${route}-${label}`}><Link className="dash-link" to={route}>{label} <ArrowUpRight size={15} aria-hidden="true" /></Link></li>
              ))}
            </ul>
          </motion.div>
          <motion.div className="dash-story-preview-stack" style={{ opacity: entryOpacity, x: previewX, y: entryY }}>
            <figure className="dash-story-stage" data-scene={index}>
              <div className="dash-story-stage-head">
                <span className="dash-story-stage-label">
                  {index === 0 && <Layers size={22} strokeWidth={1.8} aria-hidden="true" />}
                  {product}
                </span>
                <small>Sample data</small>
              </div>
              <div className="dash-story-art">
                <Preview key={String(animate)} progress={progress} />
              </div>
              <figcaption className="sr-only">{caption}</figcaption>
            </figure>
            <motion.aside className="dash-story-takeaway" style={{ opacity: takeawayOpacity, y: takeawayY }}>
              <span className="dash-story-takeaway-number" aria-hidden="true">0{index + 1}</span>
              <div>
                <span className="dash-story-takeaway-label">{takeawayLabel}</span>
                <strong>{takeawayTitle}</strong>
                <p>{takeaway}</p>
              </div>
              <span className="dash-story-takeaway-check" aria-hidden="true"><Check size={17} /></span>
            </motion.aside>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

export default function DashboardStory() {
  const [animate, setAnimate] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const story = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!window.matchMedia) return;
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const sync = () => setAnimate(preference.matches);
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const node = story.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      const active = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!active) return;
      const index = Number((active.target as HTMLElement).dataset.storyScene);
      if (Number.isInteger(index)) setActiveStep(index);
    }, { rootMargin: '-40% 0px -48% 0px', threshold: [0, .1, .25, .5] });
    node.querySelectorAll<HTMLElement>('[data-story-scene]').forEach((chapter) => observer.observe(chapter));
    return () => observer.disconnect();
  }, []);

  return (
    <section className="dash-story" aria-labelledby="dashboard-story-title" ref={story}>
      <div className="dash-story-intro">
        <div className="dash-story-heading-row">
          <DashboardTextReveal as="h2" id="dashboard-story-title" className="dash-story-title" text="Learn it. Build it. Own the interview." lineBreakBefore="Own" />
          <DashboardTextReveal as="p" className="dash-story-lede" text="Build the skill one clear step at a time—from recognizing a pattern to explaining your choices with confidence." />
        </div>
        <nav className="dash-story-steps" aria-label="Practice journey">
          {['Learn', 'Practice', 'Explain'].map((label, index) => (
            <Link
              key={label}
              to={`#dashboard-scene-${index}`}
              className="dash-story-step"
              data-active={activeStep === index}
              aria-current={activeStep === index ? 'step' : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                const target = document.getElementById(`dashboard-scene-${index}`);
                if (!target) return;
                event.preventDefault();
                const lenis = getLenis();
                if (lenis) lenis.scrollTo(target, { offset: -96, immediate: !animate });
                else target.scrollIntoView({ behavior: animate ? 'smooth' : 'auto', block: 'start' });
                window.history.pushState(window.history.state, '', `#dashboard-scene-${index}`);
              }}
            >
              <span className="dash-story-step-number">0{index + 1}</span>
              <span>{label}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </div>
      <div className="dash-story-chapters">
        {scenes.map(({ title }, index) => <StoryChapter key={title} index={index} animate={animate} />)}
      </div>
    </section>
  );
}
