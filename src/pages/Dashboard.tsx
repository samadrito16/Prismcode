import {
  ArrowRight,
  BarChart2,
  Code2,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Terminal,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { platformRoadmapCards } from '../data/platformRoadmap';
import DashboardHero from '../components/DashboardHero';
import SlidingTopicsTicker from '../components/SlidingTopicsTicker';
import StarterRouteSection from '../components/StarterRouteSection';
import {
  DailyChallengeCard,
  ContinueWhereYouLeftOff,
} from '../components/OverviewSections';
import { AdaptiveSkillBrainCard } from '../components/ai/AdaptiveSkillBrainCard';

export default function Dashboard() {
  return (
    <div className="space-y-12 dashboard-page pb-16">
      <DashboardHero />

      <SlidingTopicsTicker />

      <div className="overview-lower-enter space-y-12">
        <div className="space-y-6">
          <StarterRouteSection />
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[1.35fr_0.95fr]">
            <DailyChallengeCard />
            <AdaptiveSkillBrainCard compact />
          </div>
          <ContinueWhereYouLeftOff />
        </div>

        <section className="space-y-6 pt-4" aria-labelledby="practice-journey-title">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="mb-1 text-xs font-medium text-muted">
                Your next steps
              </p>
              <h2 id="practice-journey-title" className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-primary">
                Explore practice
              </h2>
              <p className="mt-2 text-sm text-secondary leading-6">
                Build your skills, put them to work, and see your progress across one connected journey
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-5">
            {practiceStages.map((stage) => (
              <PracticeStage key={stage.id} stage={stage} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

const practiceSummaries: Record<string, string> = {
  'placement-simulator': 'Practice timed company assessments and review your results',
  'problem-arena': 'Solve coding problems across topics and difficulty levels',
  'pattern-mastery': 'Learn common problem-solving patterns through guided drills',
  'ai-code-review': 'Review and debug multi-file code challenges',
  'learning-paths': 'Follow guided paths from fundamentals to interview practice',
  'cloud-ide': 'Write and run code in the browser workspace',
  'daily-challenges': 'Build a practice habit with a new daily challenge',
  'competitive-benchmarks': 'Compare your progress on the leaderboard',
  'progress-analytics': 'See your activity and track your progress over time',
};

const practiceStages: {
  id: string;
  number: string;
  title: string;
  description: string;
  featuredId: string;
  supportingIds: string[];
  icon: LucideIcon;
  accent: string;
  accentSurface: string;
  accentDot: string;
}[] = [
  {
    id: 'learn',
    number: '01',
    title: 'Learn',
    description: 'Build strong foundations, one concept and pattern at a time',
    featuredId: 'learning-paths',
    supportingIds: ['pattern-mastery'],
    icon: Compass,
    accent: 'text-sky-600 dark:text-sky-400',
    accentSurface: 'bg-sky-500/10',
    accentDot: 'bg-sky-500',
  },
  {
    id: 'practice',
    number: '02',
    title: 'Practice',
    description: 'Solve, debug, and build with hands-on challenges',
    featuredId: 'problem-arena',
    supportingIds: ['daily-challenges', 'ai-code-review', 'cloud-ide'],
    icon: Code2,
    accent: 'text-teal-700 dark:text-teal-300',
    accentSurface: 'bg-teal-500/10',
    accentDot: 'bg-teal-500',
  },
  {
    id: 'track',
    number: '03',
    title: 'Track your progress',
    description: 'Check your activity, compare results, and test your readiness',
    featuredId: 'progress-analytics',
    supportingIds: ['placement-simulator', 'competitive-benchmarks'],
    icon: BarChart2,
    accent: 'text-amber-700 dark:text-amber-300',
    accentSurface: 'bg-amber-500/10',
    accentDot: 'bg-amber-500',
  },
];

function PracticeStage({ stage }: { stage: (typeof practiceStages)[number] }) {
  const featuredCard = platformRoadmapCards.find((card) => card.id === stage.featuredId);
  if (!featuredCard) return null;
  const StageIcon = stage.icon;

  return (
    <article
      aria-labelledby={`practice-stage-${stage.id}`}
      className="flex min-w-0 flex-col rounded-2xl border p-5 sm:p-6 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
      style={{ backgroundColor: 'var(--ca-surface)', borderColor: 'var(--ca-border)' }}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--ca-border)] bg-[var(--ca-surface-muted)] text-secondary"
          aria-hidden="true"
        >
          <StageIcon size={16} strokeWidth={1.5} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-medium tabular-nums text-muted">{stage.number}</span>
            <span className="h-px flex-1 bg-[var(--ca-border)]" aria-hidden="true" />
          </div>
          <h3 id={`practice-stage-${stage.id}`} className="mt-1 font-display text-lg font-medium tracking-tight text-primary">
            {stage.title}
          </h3>
        </div>
      </div>

      <p className="mt-3 min-h-12 text-sm leading-6 text-secondary">{stage.description}</p>

      <Link
        to={featuredCard.link}
        className="group apple-press overview-card-interactive mt-4 flex min-h-36 flex-col justify-between rounded-xl border p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ca-accent-solid)]"
        style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
      >
        <div>
          <span className="flex items-center gap-2 text-xs font-medium text-muted">
            <span className={`size-1.5 rounded-full ${stage.accentDot}`} aria-hidden="true" />
            Featured
          </span>
          <span className="mt-2 flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm font-medium leading-5 text-primary">{featuredCard.title}</span>
              <span className="mt-1 block text-xs leading-5 text-secondary">{practiceSummaries[featuredCard.id]}</span>
            </span>
            <ArrowRight
              className="mt-0.5 shrink-0 text-secondary transition-transform duration-150 ease-[var(--ca-ease)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5"
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </span>
        </div>
        <span className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium ${stage.accent}`}>
          {featuredCard.linkText}
        </span>
      </Link>

      <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--ca-border)' }}>
        <p className="px-2 pb-1.5 text-xs font-medium text-muted">
          Also in this stage
        </p>
        <ul className="space-y-1">
          {stage.supportingIds.map((id) => {
            const card = platformRoadmapCards.find((item) => item.id === id);
            if (!card) return null;
            return (
              <li key={card.id}>
                <Link
                  to={card.link}
                  className="group apple-press flex min-h-10 items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm text-secondary transition-[background-color,color,transform] duration-150 ease-[var(--ca-ease)] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--ca-surface-muted)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-primary focus-visible:outline-2 focus-visible:outline-[var(--ca-accent-solid)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-muted" aria-hidden="true">{getCardIcon(card.id)}</span>
                    <span className="min-w-0 whitespace-normal break-words leading-5">{card.title}</span>
                  </span>
                  <ArrowRight
                    className="shrink-0 text-muted opacity-50 transition-[transform,opacity] duration-150 ease-[var(--ca-ease)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}

function getCardIcon(id: string) {
  switch (id) {
    case 'placement-simulator':
      return <GraduationCap size={16} strokeWidth={1.5} className="text-muted" />;
    case 'problem-arena':
      return <Code2 size={16} strokeWidth={1.5} className="text-muted" />;
    case 'pattern-mastery':
      return <Layers size={16} strokeWidth={1.5} className="text-muted" />;
    case 'learning-paths':
      return <Compass size={16} strokeWidth={1.5} className="text-muted" />;
    case 'cloud-ide':
      return <Terminal size={16} strokeWidth={1.5} className="text-muted" />;
    case 'daily-challenges':
      return <Flame size={16} strokeWidth={1.5} className="text-muted" />;
    case 'competitive-benchmarks':
      return <Trophy size={16} strokeWidth={1.5} className="text-muted" />;
    case 'progress-analytics':
      return <BarChart2 size={16} strokeWidth={1.5} className="text-muted" />;
    default:
      return <Layers size={16} strokeWidth={1.5} className="text-muted" />;
  }
}

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const cls =
    difficulty === 'Easy'
      ? 'difficulty-easy'
      : difficulty === 'Medium'
      ? 'difficulty-medium'
      : 'difficulty-hard';
  return <span className={`difficulty-badge ${cls}`}>{difficulty}</span>;
}
